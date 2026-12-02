// The template overlap check sees the heading and note plates templatePicture draws, not only box labels.
import { expect, it } from 'vitest';
import { TEMPLATES } from './templateBoxes';
import { coveredAreas, NOTES } from './templates';

it('finds no label, heading or note over a box in the shipped templates', () => {
  for (const t of TEMPLATES) expect(coveredAreas(t), t.file).toEqual([]);
});

it('fails when the heading moves onto a writable row', () => {
  const t = TEMPLATES.find((x) => x.file === 'TMENU')!;
  const box = t.boxes[0];
  expect(coveredAreas(t, { ...NOTES.TMENU, y: box.y })).not.toEqual([]);
});

it('fails when a note line moves onto a writable row', () => {
  const t = TEMPLATES.find((x) => x.file === 'TSCORES')!;
  const box = t.boxes[t.boxes.length - 1];
  expect(coveredAreas(t, { ...NOTES.TSCORES, linesY: box.y })).not.toEqual([]);
});
