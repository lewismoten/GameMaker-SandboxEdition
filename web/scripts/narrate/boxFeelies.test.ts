// The Feelies retake must replace the rejected audio, not just its container or index hash.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { tourLines } from '../../src/tour/lines';
import { spokenOf, textHash, type VoiceIndex } from './lineIndex';

it('ships a different decoded take for the corrected Infocom pronunciation', () => {
  const file = fileURLToPath(new URL('../../public/tour/voice/box/box-feelies.ogg', import.meta.url));
  const decoded = execFileSync(process.env.FFMPEG ?? 'ffmpeg', ['-loglevel', 'error', '-i', file, '-f', 'md5', '-'], { encoding: 'utf8' }).trim();
  // Both the original and the rejected retake decode to this stream. Listening is still
  // needed to judge pronunciation; this guards against shipping that same take again.
  expect(decoded).not.toBe('MD5=511cfa2ff555f3d1b707e9df9af57c15');
});

it('keeps the historical caption spelling and indexes the new spoken form', () => {
  const line = tourLines().find((line) => line.id === 'box-feelies')!;
  const index = JSON.parse(readFileSync(new URL('../../public/tour/voice/index.json', import.meta.url), 'utf8')) as VoiceIndex;
  expect(line.text).toContain('Infocom started that.');
  expect(spokenOf(line)).toContain('Info-com started that.');
  expect(index[line.id]).toMatchObject({ text: line.text, hash: textHash(spokenOf(line)) });
});
