// RIFF/WAVE PCM files: a mono writer (8-bit unsigned or 16-bit signed), a general reader and a
// strict mono 8-bit reader. Format documented by Microsoft, credited in NOTICE.md. No imports,
// so it works in Node and browsers.

/** Float samples (-1..1) to 8-bit unsigned PCM, the way a Sound Blaster .VOC stores them (silence = 128). */
export function toPcm8(samples: Float32Array): Uint8Array {
  const out = new Uint8Array(samples.length);
  for (let i = 0; i < samples.length; i++) out[i] = Math.max(0, Math.min(255, Math.round(samples[i] * 128 + 128)));
  return out;
}

/** Float samples (-1..1) to 16-bit signed PCM (-32767..32767); values outside -1..1 are clipped. */
export function toPcm16(samples: Float32Array): Int16Array {
  const out = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) out[i] = Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767);
  return out;
}

/** A mono WAV file: 8-bit unsigned PCM (Uint8Array) or 16-bit signed PCM (Int16Array). */
export function encodeWav(pcm: Uint8Array | Int16Array, sampleRate: number): Uint8Array {
  const bytesPer = pcm instanceof Int16Array ? 2 : 1;
  const dataLen = pcm.length * bytesPer;
  const pad = dataLen & 1; // RIFF chunks are word aligned
  const out = new Uint8Array(44 + dataLen + pad);
  const v = new DataView(out.buffer);
  const tag = (o: number, s: string) => [...s].forEach((c, i) => (out[o + i] = c.charCodeAt(0)));
  const rate = Math.round(sampleRate);
  tag(0, 'RIFF');
  v.setUint32(4, 36 + dataLen + pad, true);
  tag(8, 'WAVE');
  tag(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * bytesPer, true);
  v.setUint16(32, bytesPer, true);
  v.setUint16(34, bytesPer * 8, true);
  tag(36, 'data');
  v.setUint32(40, dataLen, true);
  if (pcm instanceof Int16Array) for (let i = 0; i < pcm.length; i++) v.setInt16(44 + i * 2, pcm[i], true);
  else out.set(pcm, 44);
  return out;
}

/** Reads a PCM WAV's format and raw sample bytes (any rate, bit depth or channel count). */
export function parseWav(bytes: Uint8Array): { sampleRate: number; bits: number; channels: number; data: Uint8Array } {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const str = (o: number) => String.fromCharCode(...bytes.subarray(o, o + 4));
  if (str(0) !== 'RIFF' || str(8) !== 'WAVE') throw new Error('Not a WAV file');
  let p = 12;
  let fmt: { sampleRate: number; bits: number; channels: number } | undefined;
  let data: Uint8Array | undefined;
  while (p + 8 <= bytes.length) {
    const id = str(p);
    const len = v.getUint32(p + 4, true);
    if (len > bytes.length - p - 8) throw new Error(`WAV chunk ${id} is cut short`);
    if (id === 'fmt ') {
      if (len < 16) throw new Error('WAV fmt chunk is shorter than 16 bytes');
      if (v.getUint16(p + 8, true) !== 1) throw new Error('Only PCM WAV is supported');
      fmt = { channels: v.getUint16(p + 10, true), sampleRate: v.getUint32(p + 12, true), bits: v.getUint16(p + 22, true) };
    } else if (id === 'data') data ??= bytes.subarray(p + 8, p + 8 + len);
    if (fmt && data) return { ...fmt, data };
    p += 8 + len + (len & 1);
  }
  throw new Error(data ? 'WAV without format' : 'WAV without data');
}

/** Reads a mono 8-bit unsigned PCM WAV; undefined for any other PCM layout, throws on damaged files. */
export function pcm8Wav(bytes: Uint8Array): { samples: Uint8Array; sampleRate: number } | undefined {
  const tag = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (bytes.length < 12 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let sampleRate: number | undefined;
  let samples: Uint8Array | undefined;
  for (let at = 12; at + 8 <= bytes.length;) {
    const name = tag(at);
    const size = view.getUint32(at + 4, true);
    const start = at + 8;
    if (size > bytes.length - start) throw new Error('Truncated WAV chunk');
    if (name === 'fmt ') {
      if (size < 16) throw new Error('Truncated WAV format');
      if (view.getUint16(start, true) !== 1 || view.getUint16(start + 2, true) !== 1 || view.getUint16(start + 14, true) !== 8) return undefined;
      if (view.getUint16(start + 12, true) !== 1) throw new Error('Invalid mono 8-bit WAV alignment');
      sampleRate = view.getUint32(start + 4, true);
      if (!sampleRate) throw new Error('Invalid WAV sample rate');
    } else if (name === 'data') samples = bytes.subarray(start, start + size);
    at = start + size + (size & 1);
  }
  if (!sampleRate || !samples) throw new Error('WAV is missing its format or sample data');
  return { sampleRate, samples };
}
