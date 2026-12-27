// Replay a generated DOS asset by its format and seed. Check both the model and the bytes of its second save.
import { deepStrictEqual } from 'node:assert/strict';
import { it } from 'vitest';
import { decodeGif, encodeGif } from '@lewismoten/gamemaker-sandbox-engine/formats/gif';
import { HIGH_SCORES, parseHighScores, serializeHighScores } from '@lewismoten/gamemaker-sandbox-engine/formats/highscore';
import { PALETTE_SIZE } from '@lewismoten/gamemaker-sandbox-engine/formats/palette';
import { decodeVoc, encodeVoc, serializeVoc } from '@lewismoten/gamemaker-sandbox-engine/formats/voc';
import { VOC_MAX_SAMPLES } from '../src/audio/vocLimit';
import { mulberry32 } from '../src/seededRandom';

const seeds = Array.from({ length: 128 }, (_, i) => i);

function picker(seed: number) {
  const random = mulberry32(seed);
  return (length: number) => Math.floor(random() * length);
}

function roundTrip<T>(value: T, write: (v: T) => Uint8Array, read: (bytes: Uint8Array) => T) {
  const bytes = write(value);
  const loaded = read(bytes);
  deepStrictEqual(loaded, value);
  deepStrictEqual(write(loaded), bytes);
}

it.each(seeds)('round-trips a high-score table with seed %i', (seed) => {
  const pick = picker(seed);
  // code/GM/HISCOREL.C:16-17,61 stores a signed long and a 30-byte C string printed with %s.
  // Seed 1 puts all 255 nonzero CP437 bytes across names; the remaining byte terminates each field.
  const scores = Array.from({ length: HIGH_SCORES }, (_, slot) => {
    const length = seed === 1 ? 29 : pick(30);
    const name = Array.from({ length }, (_, i) => String.fromCharCode(1 + (seed === 1 ? (slot * 29 + i) % 255 : pick(255)))).join('');
    return { score: pick(0x100000000) - 0x80000000, name };
  });
  scores[0].score = 0x7fffffff;
  scores[HIGH_SCORES - 1].score = -0x80000000;
  scores.sort((a, b) => b.score - a.score);
  if (seed === 0) scores.fill({ score: 0, name: '' });
  roundTrip(scores, serializeHighScores, parseHighScores);
});

it.each(seeds)('round-trips an indexed GIF with seed %i', (seed) => {
  const pick = picker(seed);
  const width = seed === 0 ? 1 : 1 + pick(96);
  const height = seed === 0 ? 1 : 1 + pick(64);
  // code/GM/GIFC.C:188-193 reduces each component to six bits before displaying the picture.
  const palette = Uint8Array.from({ length: PALETTE_SIZE }, () => pick(64));
  palette.fill(0, 0, 3);
  palette.fill(63, PALETTE_SIZE - 3);
  const pixels = Uint8Array.from({ length: width * height }, () => pick(256));
  pixels[0] = 0;
  pixels[pixels.length - 1] = 255;
  roundTrip({ width, height, pixels, palette }, encodeGif, decodeGif);
});

it.each(seeds)('round-trips a PCM voice with seed %i', (seed) => {
  const pick = picker(seed);
  // code/GM/SOUNDC.C:204 reads the whole file with a 16-bit byte count.
  const length = seed === 0 ? 0 : seed === 1 ? VOC_MAX_SAMPLES : pick(1025);
  const samples = new Float32Array(length);
  for (let i = 0; i < length; i++) samples[i] = (pick(256) - 128) / 128;
  // Generate rates the type-1 block can represent exactly (up to integer-Hz rounding).
  const sampleRate = Math.round(1_000_000 / (1 + pick(256)));
  roundTrip({ samples, sampleRate }, serializeVoc, decodeVoc);
});

it('retains PCM byte zero when a one-sample voice is saved again', () => {
  const bytes = encodeVoc(Float32Array.of(0), 8000);
  bytes[32] = 0; // First unsigned sample, immediately after the type-1 block header.
  const voice = decodeVoc(bytes);
  deepStrictEqual(serializeVoc(voice), bytes);
});
