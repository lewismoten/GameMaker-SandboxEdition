// Keep the contributor rule consistent with the catalog's per-game reveal.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const POLICY =
  "Until the player opens that game's gate, it must never be named, counted, linked or hinted at in anything the player sees, including the site, the desk, other games, manuals, downloads lists, tours and screenshots. Once that gate opens, the catalog may show that game's entry and its box may appear on the desk.";

const TEST_PROFILES =
  "Test browsers and screenshot profiles must start with both gates closed (no felt eggs and no tin hearts found, so `secretsRevealed()` is 0), or a secret game's box can show.";

/** The whole rule, word for word: no sentence may be added before, between or after these. */
const RULE = `- A game is secret when its \`about.json\` has \`"secret": true\`. ${POLICY} Code, commit messages and history may name it; a developer reading the repository is allowed to find it. - ${TEST_PROFILES}`;

const squash = (text: string) => text.replace(/\s+/g, ' ');

function rule(guide: string): string {
  return squash(guide.split('- **Secret games:**')[1]?.split(/^\S/m)[0] ?? '');
}

const guide = readFileSync(new URL('../../AGENTS.md', import.meta.url), 'utf8');

it('keeps undiscovered games secret and permits their earned catalog reveal', () => {
  expect(rule(guide)).toContain(POLICY);
});

it('requires both gates closed in test profiles, and the rule says nothing more', () => {
  expect(rule(guide).trim()).toBe(RULE);
});

it.each([
  ['negated requirement', 'must start with both gates closed', 'need not start with both gates closed'],
  ['dropped hearts condition', ' and no tin hearts found', ''],
  ['nonzero reveal', '`secretsRevealed()` is 0', '`secretsRevealed()` is nonzero'],
  ['appended exception', TEST_PROFILES, `${TEST_PROFILES} Secret games may also be named in tours before any gate opens.`],
  ['exception after the policy', POLICY, `${POLICY} Secret games may also be named in tours before any gate opens.`],
])('the full-rule match fails on %s', (_name, from, to) => {
  expect(rule(guide)).toContain(from);
  expect(rule(guide).replace(from, to).trim()).not.toBe(RULE);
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
