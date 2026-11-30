// Keep the contributor rule consistent with the catalog's per-game reveal.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const POLICY =
  "Until the player opens that game's gate, it must never be named, counted, linked or hinted at in anything the player sees, including the site, the desk, other games, manuals, downloads lists, tours and screenshots. Once that gate opens, the catalog may show that game's entry and its box may appear on the desk.";

const squash = (text: string) => text.replace(/\s+/g, ' ');

function rule(guide: string): string {
  return squash(guide.split('- **Secret games:**')[1]?.split(/^\S/m)[0] ?? '');
}

const guide = readFileSync(new URL('../../AGENTS.md', import.meta.url), 'utf8');

it('keeps undiscovered games secret and permits their earned catalog reveal', () => {
  expect(rule(guide)).toContain(POLICY);
});

it('requires both gates closed in test profiles', () => {
  expect(rule(guide)).toMatch(/both gates closed[^.]*secretsRevealed\(\)/);
});

it.each([
  ['weakened prohibition', 'must never be named', 'may be named'],
  ['gate condition for any game', "that game's gate", 'a gate'],
  ['dropped desk-box permission', ' and its box may appear on the desk', ''],
  ['dropped catalog permission', "the catalog may show that game's entry and ", ''],
])('the match fails on %s', (_name, from, to) => {
  expect(POLICY).toContain(from);
  expect(rule(guide).replace(from, to)).not.toContain(POLICY);
});
