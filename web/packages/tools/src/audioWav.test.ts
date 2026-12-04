// The WAV writer and readers: headers, word padding, 16-bit clipping and read-back.
import { describe, expect, it } from 'vitest';
import { encodeWav, parseWav, pcm8Wav, toPcm16, toPcm8 } from './audioWav';

describe('audio-wav', () => {
  it('writes a 16-bit mono header that parseWav reads back', () => {
    const wav = encodeWav(new Int16Array([0, 1000, -1000]), 22050);
    expect(wav.length).toBe(44 + 6);
    const v = new DataView(wav.buffer);
    expect(String.fromCharCode(...wav.subarray(0, 4))).toBe('RIFF');
    expect(v.getUint32(4, true)).toBe(36 + 6);
    expect(v.getUint32(28, true)).toBe(44100);
    const back = parseWav(wav);
    expect(back).toMatchObject({ sampleRate: 22050, bits: 16, channels: 1 });
    expect([...new Int16Array(back.data.slice().buffer)]).toEqual([0, 1000, -1000]);
  });

  it('pads an odd 8-bit data chunk and pcm8Wav reads it', () => {
    const wav = encodeWav(toPcm8(new Float32Array([0, 1, -1])), 11025);
    expect(wav.length).toBe(44 + 3 + 1);
    expect(new DataView(wav.buffer).getUint32(4, true)).toBe(36 + 4);
    const back = pcm8Wav(wav);
    expect(back?.sampleRate).toBe(11025);
    expect([...(back?.samples ?? [])]).toEqual([128, 255, 0]);
    expect(pcm8Wav(encodeWav(new Int16Array(2), 8000))).toBeUndefined();
  });

  it('clips 16-bit samples symmetrically', () => {
    expect([...toPcm16(new Float32Array([2, -2, 0.5, -0.5, 1, -1]))]).toEqual([32767, -32767, 16384, -16383, 32767, -32767]);
  });
});
