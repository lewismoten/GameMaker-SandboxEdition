// Optional sky variants must fit together with their touch and timer replacements.
import { expect, it } from 'vitest';
import { MLEN } from '@lewismoten/gamemaker-sandbox-engine/formats/map';
import { ORIGIN, StarterMap } from '../../kit/starter/map';
import { dress } from './dress';
import { need, newBook, type Level, type Timed } from './levels/common';
import { buildPalette } from './palette';

function street(prop: string, slots: number) {
  const pal = buildPalette();
  const book = newBook(pal);
  const timed: Timed[] = [];
  need(book, pal, prop, timed);
  const map = new StarterMap(book, [...Array<string>(12).fill(' '), 'S']);
  map.set(0, 11, prop); // Lowest band, six rows above the ground.
  const level: Level = { book, map, timed, file: 'test', title: '', hero: 'rory', hint: '', mood: 'yard', song: '' };
  dress(level, pal);
  while (book.index.size < book.size - slots) book.add('fill' + book.index.size, book.pics.get('sky')!);
  const placed = map.done().blocks[(ORIGIN + 11) * MLEN + ORIGIN];
  return { book, placed, timed };
}

it('keeps the leaf on plain paper when its touch replacement would consume the last slot', () => {
  const { book, placed } = street('leaf', 1);
  expect(placed).toBe(book.n('leaf'));
  expect(book.index.size).toBe(149);
  expect(book.has('leafFlat~1')).toBe(false);
});

it('fits the leaf and its touch replacement in exactly two slots', () => {
  const { book, placed } = street('leaf', 2);
  expect(placed).toBe(book.n('leaf~1'));
  expect(book.finish()[placed].touchBl).toBe(book.n('leafFlat~1'));
});

it('skips the entire wind animation when only two of its three frames would fit', () => {
  const { book, placed, timed } = street('wind0', 2);
  expect(placed).toBe(book.n('wind0'));
  expect(book.index.size).toBe(148);
  expect(timed).toHaveLength(3);
});

it('uses the last slot for a prop whose sky replacement is already printed', () => {
  const { book, placed } = street('coin', 1);
  expect(placed).toBe(book.n('coin~1'));
  expect(book.finish()[placed].touchBl).toBe(book.n('sky~1'));
});

it('fits a complete wind animation in exactly three slots', () => {
  const { book, placed, timed } = street('wind0', 3);
  expect(placed).toBe(book.n('wind0~1'));
  expect(timed.slice(3)).toEqual(expect.arrayContaining(timed.slice(0, 3).map(({ name, next, ticks }) => ({ name: name + '~1', next: next + '~1', ticks }))));
});
