// Paper headings keep every letter inside the paper at the one-line boundary.
import { expect, it } from 'vitest';
import { centered } from '@lewismoten/gamemaker-sandbox-tools/kit/pcText';
import { Book } from './book';
import { buildStarterPalette } from './palette';
import { paper } from './screens';

it.each([17, 18])('renders an unbroken %i-letter paper heading', (length) => {
  const pal = buildStarterPalette();
  const book = new Book('bbl');
  const heading = 'ABCDEFGHIJKLMNOPQR'.slice(0, length);
  const expected = paper(pal, book, '');
  if (length === 17) centered(expected, 14, heading, pal.c('wood', 1), 2);
  else {
    centered(expected, 5, heading.slice(0, 9), pal.c('wood', 1), 2);
    centered(expected, 20, heading.slice(9), pal.c('wood', 1), 2);
  }
  expect(paper(pal, book, heading).px).toEqual(expected.px);
});
