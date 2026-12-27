// Tests: Reading and writing zip files (the archives package).
import { describe, expect, it, vi } from 'vitest';
import { createZip, listZip, readZip, isZip, crc32 } from '@lewismoten/gamemaker-sandbox-archives/zip';

describe('zip', () => {
  it('recognizes an empty archive', async () => {
    const bytes = await createZip([]);
    expect(isZip(bytes)).toBe(true);
    expect(await readZip(bytes)).toEqual([]);
  });

  it('reads the real directory when the comment contains an empty ZIP end record', async () => {
    const entries = [{ name: 'LEVEL.GAM', data: Uint8Array.of(42) }];
    const zip = await createZip(entries);
    const comment = await createZip([]);
    const bytes = new Uint8Array(zip.length + comment.length);
    bytes.set(zip);
    bytes.set(comment, zip.length);
    new DataView(bytes.buffer).setUint16(zip.length - 2, comment.length, true);
    expect(listZip(bytes).map((entry) => entry.name)).toEqual(['LEVEL.GAM']);
    expect(await readZip(bytes)).toEqual(entries);
  });

  it('reads a game ZIP after a complete empty ZIP', async () => {
    const entries = [{ name: 'LEVEL.GAM', data: Uint8Array.of(42) }];
    const prefix = await createZip([]);
    const game = await createZip(entries);
    const bytes = new Uint8Array(prefix.length + game.length);
    bytes.set(prefix);
    bytes.set(game, prefix.length);
    expect(await readZip(bytes)).toEqual(entries);
  });

  it('reports a truncated archive comment', async () => {
    const zip = await createZip([]);
    new DataView(zip.buffer, zip.byteOffset).setUint16(zip.length - 2, 10, true);
    await expect(readZip(zip)).rejects.toThrow(/truncated ZIP archive comment/i);
  });

  it('says a zip cut short before its list of files is cut short', async () => {
    const zip = await createZip([{ name: 'LEVEL.GAM', data: new Uint8Array(200).fill(7) }]);
    expect(() => listZip(zip.subarray(0, 100))).toThrow('The ZIP file is cut short: its list of files is missing.');
    expect(() => listZip(new Uint8Array(100))).toThrow('Not a ZIP file');
  });

  it('computes CRC-32', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  it('writes both classic ZIP counts at 65,535 entries and rejects 65,536', async () => {
    const data = new Uint8Array();
    const entries = Array.from({ length: 65535 }, (_, i) => ({ name: String(i), data }));
    const zip = await createZip(entries);
    const endRecord = new DataView(zip.buffer, zip.byteOffset + zip.length - 22);
    expect(endRecord.getUint16(8, true)).toBe(65535); // Entries on this disk
    expect(endRecord.getUint16(10, true)).toBe(65535); // Total entries

    entries.push({ name: 'overflow', data });
    await expect(createZip(entries)).rejects.toThrow(/too many entries/i);
  });

  it('round-trips stored and deflated entries', async () => {
    const big = new Uint8Array(5000).map((_, i) => i % 7);
    const entries = [
      { name: 'a.txt', data: new TextEncoder().encode('hi') },
      { name: 'game/big.bin', data: big },
    ];
    const zip = await createZip(entries);
    expect(zip.length).toBeLessThan(big.length);
    const back = await readZip(zip);
    expect(back.map((e) => e.name)).toEqual(['a.txt', 'game/big.bin']);
    expect(Buffer.compare(back[1].data, big)).toBe(0);
    expect(new TextDecoder().decode(back[0].data)).toBe('hi');
  });

  it.each([true, false])('rejects a CRC mismatch (store=%s)', async (store) => {
    const name = 'game/level.map';
    const zip = await createZip([{ name, data: new Uint8Array(256).fill(42), store }]);
    const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
    expect(view.getUint16(8, true)).toBe(store ? 0 : 8);
    if (store) zip[30 + name.length] ^= 1;
    else {
      // Keep the deflate stream valid so only the CRC check can detect the mismatch.
      const directory = view.getUint32(zip.length - 6, true);
      zip[directory + 16] ^= 1;
    }
    await expect(readZip(zip)).rejects.toThrow('The ZIP entry game/level.map is damaged (CRC-32 mismatch)');
  });
});

it('cancels an in-progress CRC check of a large stored ZIP entry', async () => {
  const bytes = await createZip([{ name: 'large.fli', data: new Uint8Array(3 * 1024 * 1024), store: true }]);
  const abort = new AbortController();
  vi.useFakeTimers();
  const copies = vi.spyOn(Uint8Array.prototype, 'set');
  const slices = vi.spyOn(Uint8Array.prototype, 'slice');
  try {
    const pending = readZip(bytes, { maxEntries: 1, maxBytes: 4 * 1024 * 1024, signal: abort.signal });
    const canceled = expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(vi.getTimerCount()).toBe(1);
    abort.abort();
    await vi.runAllTimersAsync();
    await canceled;
    expect(copies.mock.calls.map(([part]) => part.length)).toEqual([1 << 20]);
    expect(slices).not.toHaveBeenCalled();
  } finally {
    copies.mockRestore();
    slices.mockRestore();
    vi.useRealTimers();
  }
});

it.each([
  { count: 128, size: 0, tick: 1, reads: 8 },
  { count: 8, size: 0, tick: 1, reads: 8 },
  { count: 128, size: 16 * 1024, tick: 0, reads: 64 },
  { count: 64, size: 16 * 1024, tick: 0, reads: 64 },
  { count: 1, size: 1 << 20, tick: 0, reads: 1 },
  { count: 512, size: 0, tick: 0, reads: 256 },
])('delivers queued cancellation after $reads of $count stored entries ($size bytes, clock step $tick ms)', async ({ count, size, tick, reads }) => {
  const entries = Array.from({ length: count }, (_, i) => ({ name: `file-${i}.bin`, data: new Uint8Array(size), store: true }));
  const bytes = await createZip(entries);
  const directory = new DataView(bytes.buffer).getUint32(bytes.length - 6, true);
  const abort = new AbortController();
  let filesRead = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Start the clock and queue Cancel on the first body read so directory yields cannot satisfy the test.
  const subarray = bytes.subarray.bind(bytes);
  vi.spyOn(bytes, 'subarray').mockImplementation((start, end) => {
    if (start !== undefined && start <= directory) {
      filesRead++;
      if (filesRead === 1) timer = setTimeout(() => abort.abort(), 0);
    }
    return subarray(start, end);
  });
  let elapsed = 0;
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => (elapsed += filesRead ? tick : 0));
  try {
    await expect(readZip(bytes, { maxEntries: entries.length, maxBytes: entries.length * size, signal: abort.signal })).rejects.toMatchObject({
      name: 'AbortError',
    });
    expect(filesRead).toBe(reads);
  } finally {
    clearTimeout(timer);
    clock.mockRestore();
  }
});

it('honors an immediate abort while the final one-byte stored entry is pending', async () => {
  const zip = await createZip([{ name: 'one', data: Uint8Array.of(1), store: true }]);
  const abort = new AbortController();
  const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
  try {
    const pending = readZip(zip, { maxBytes: 1, maxEntries: 1, signal: abort.signal });
    abort.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  } finally {
    clock.mockRestore();
  }
});

it.each([0, 2])('resets the byte budget after a large stored entry followed by %i small files', async (smallFiles) => {
  const sizes = [3 << 20, ...Array<number>(smallFiles).fill(1 << 19)];
  const entries = sizes.map((size, i) => ({ name: String(i), data: new Uint8Array(size).fill(i + 1), store: true }));
  const zip = await createZip(entries);
  vi.useFakeTimers();
  const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
  const timers = vi.spyOn(globalThis, 'setTimeout');
  try {
    const pending = readZip(zip);
    await vi.runAllTimersAsync();
    const result = await pending;
    expect(timers).toHaveBeenCalledTimes(smallFiles ? 4 : 3);
    zip.fill(0);
    expect(result.map(({ data }) => crc32(data))).toEqual(entries.map(({ data }) => crc32(data)));
  } finally {
    timers.mockRestore();
    clock.mockRestore();
    vi.useRealTimers();
  }
});

it('honors cancellation between listing and reading a ZIP entry', async () => {
  const bytes = await createZip([{ name: 'file.txt', data: Uint8Array.of(1) }]);
  const abort = new AbortController();
  const entries = listZip(bytes, { maxEntries: 1, maxBytes: 10, signal: abort.signal });
  abort.abort();
  await expect(entries[0].read()).rejects.toMatchObject({ name: 'AbortError' });
  await expect(readZip(bytes, { maxEntries: 1, maxBytes: 10, signal: abort.signal })).rejects.toMatchObject({ name: 'AbortError' });
});

it('preserves a TypeError cancellation reason during deflate inflation', async () => {
  const bytes = await createZip([{ name: 'large', data: new Uint8Array(5000) }]);
  expect(new DataView(bytes.buffer, bytes.byteOffset).getUint16(8, true)).toBe(8);
  const entry = listZip(bytes)[0];
  const abort = new AbortController();
  const reason = new TypeError('cancelled');
  const pending = entry.read(abort.signal);
  abort.abort(reason);
  await expect(pending).rejects.toBe(reason);
});

it.each([
  { api: 'lazy', corrupt: false },
  { api: 'lazy', corrupt: true },
  { api: 'eager', corrupt: true },
])('honors cancellation while the $api stored entry read is pending (corrupt=$corrupt)', async ({ api, corrupt }) => {
  const bytes = await createZip([{ name: 'one', data: Uint8Array.of(42), store: true }]);
  if (corrupt) bytes[33] ^= 1;
  const abort = new AbortController();
  const limits = { maxEntries: 1, maxBytes: 1, signal: abort.signal };
  const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
  try {
    // A small stored read reaches the CRC await before returning its pending promise.
    const pending = api === 'lazy' ? listZip(bytes, limits)[0].read() : readZip(bytes, limits);
    abort.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  } finally {
    clock.mockRestore();
  }
});

it.each(['lazy', 'eager'])('reports an uncanceled CRC mismatch through the %s ZIP API', async (api) => {
  const bytes = await createZip([{ name: 'one', data: Uint8Array.of(42), store: true }]);
  bytes[33] ^= 1;
  const limits = { maxEntries: 1, maxBytes: 1, signal: new AbortController().signal };
  const pending = api === 'lazy' ? listZip(bytes, limits)[0].read() : readZip(bytes, limits);
  await expect(pending).rejects.toThrow('The ZIP entry one is damaged (CRC-32 mismatch)');
});
