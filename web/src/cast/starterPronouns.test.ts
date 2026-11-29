// Check how the Cast page and Starter manuals and catalog copy refer to the explorers.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { HELPER_NAMES } from '../project/starterHeroes';
import { STARTERS, withHelpers } from './castStarters';

const heroes = ['KIT', ...HELPER_NAMES];
const namedHero = new RegExp(`\\b(${heroes.join('|')})\\b`, 'i');
const pronoun = /\b(he|his|him|she|her)\b/i;
const sentences = new Intl.Segmenter('en', { granularity: 'sentence' });

it('uses they for Kit and the helpers in Cast bios and Starter copy', () => {
  const problems: string[] = [];
  function check(source: string, text: string) {
    if (!pronoun.test(text)) return;
    for (const block of text.split(/<\/(?:p|li|h[1-6])>/i)) {
      const plain = block.replace(/<[^>]+>/g, '').replace(/&nbsp;/gi, ' ');
      let previousNamed = false;
      for (const { segment } of sentences.segment(plain)) {
        const named = namedHero.test(segment);
        // Heat Waves and Here Today introduce the hero, then start the next sentence with "Behind them".
        if ((named && pronoun.test(segment)) || (previousNamed && /^\s*behind (him|her)\b/i.test(segment))) {
          problems.push(`${source}: ${segment.trim()}`);
        }
        previousNamed = named;
      }
    }
  }

  for (const member of withHelpers(STARTERS)) {
    check(member.name, member.bio);
    for (const { game, as } of member.appears) check(game, `${member.name} ${as}`);
  }

  function checkFields(source: string, value: unknown) {
    if (typeof value === 'string') check(source, value);
    else if (value && typeof value === 'object') {
      for (const [key, field] of Object.entries(value)) checkFields(`${source}.${key}`, field);
    }
  }

  const games = join(__dirname, '../../../games');
  for (const id of readdirSync(games)) {
    const aboutFile = join(games, id, 'about.json');
    if (!existsSync(aboutFile)) continue;
    const about = JSON.parse(readFileSync(aboutFile, 'utf8'));
    if (about.series !== 'starter' || !heroes.includes(about.hero)) continue;
    checkFields(`${id}/about.json`, about);
    const manual = readFileSync(join(games, id, 'manual.json'), 'utf8');
    if (pronoun.test(manual) || manual.includes('\\')) checkFields(`${id}/manual.json`, JSON.parse(manual));
  }
  expect(problems).toEqual([]);
});
