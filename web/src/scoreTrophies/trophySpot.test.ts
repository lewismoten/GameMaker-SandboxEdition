// The score trophy's words when a testing tool chose its tier: EGG.EXE and FLAGS both set it.
import { describe, expect, it } from 'vitest';
import { addEnd, emptyScores } from './scores';
import { trophyText } from './trophySpot';

describe('score trophy text', () => {
  it('names both tools that can choose a shown tier, and says what was earned', () => {
    const text = trophyText('best', emptyScores(), 2);
    expect(text).toContain('A bronze best-scores trophy.');
    expect(text).toContain('EGG.EXE or FLAGS set this one; none was earned yet.');
  });
  it('says nothing about a tool when the shown tier is the earned one', () => {
    expect(trophyText('total', emptyScores(), 0)).not.toContain('set this one');
  });
  it('says the total counts the points each play scored, not a score loaded with F6', () => {
    const r = addEnd(emptyScores(), 'g', 900, 400);
    expect(trophyText('total', r, 0)).toContain('The points scored in every finished play add up to 400, over 1 play.');
  });
});
