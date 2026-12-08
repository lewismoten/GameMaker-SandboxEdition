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
  try {
    const pending = readZip(bytes, { maxEntries: 1, maxBytes: 4 * 1024 * 1024, signal: abort.signal });
    const canceled = expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(vi.getTimerCount()).toBe(1);
    abort.abort();
    await vi.runAllTimersAsync();
    await canceled;
  } finally {
    vi.useRealTimers();
  }
});

it.each([0, 16 * 1024])('delivers queued cancellation while reading many small stored entries (%i bytes each)', async (size) => {
  const entries = Array.from({ length: 128 }, (_, i) => ({ name: `file-${i}.bin`, data: new Uint8Array(size), store: true }));
  const bytes = await createZip(entries);
  const abort = new AbortController();
  // Exercise the time budget for empty entries and the byte budget for nonempty entries.
  let elapsed = 0;
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => (elapsed += size === 0 ? 1 : 0));
  const timer = setTimeout(() => abort.abort(), 0);
  try {
    await expect(readZip(bytes, { maxEntries: entries.length, maxBytes: entries.length * size, signal: abort.signal })).rejects.toMatchObject({
      name: 'AbortError',
    });
  } finally {
    clearTimeout(timer);
    clock.mockRestore();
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
