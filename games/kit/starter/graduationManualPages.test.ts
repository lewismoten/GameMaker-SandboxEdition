// Each graduation's manual.json carries the generated Welcome, honors and hall pages, so changes to
// the unlock rule, a stage's groups, signs or a level's title cannot leave a manual behind.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { hallMadePage, hallPage, honorsPage, welcomePage } from './graduationManualPages';
import { CEREMONIES, DIPLOMA, needed, stageGames } from '../../../web/src/project/ceremonies';
import { cfg as basics } from '../../graduation-basics/src/config';
import { cfg as moving } from '../../graduation-moving/src/config';
import { cfg as heroes } from '../../graduation-heroes/src/config';
import { cfg as story } from '../../graduation-story/src/config';
import { cfg as wiring } from '../../graduation-wiring/src/config';
import { cfg as blocks } from '../../graduation-blocks/src/config';
import { cfg as diploma } from '../../graduation-diploma/src/config';

const page = (id: string, head: string): string | undefined =>
  (JSON.parse(readFileSync(new URL(`../../${id}/manual.json`, import.meta.url), 'utf8')) as { pages: { head: string; html: string }[] }).pages.find(
    (p) => p.head === head,
  )?.html;

describe('graduation manuals', () => {
  for (const cfg of [basics, moving, heroes, story, wiring, blocks, diploma])
    it(`${cfg.id} has the Welcome and honors pages graduationManual.ts writes (rerun it if this fails)`, () => {
      expect(page(cfg.id, 'Welcome')).toBe(welcomePage(cfg));
      expect(page(cfg.id, 'What the honors mean')).toBe(honorsPage(cfg));
      expect(page(cfg.id, `Level 2: ${cfg.level.title}`)).toBe(hallPage(cfg));
      const pages = (JSON.parse(readFileSync(new URL(`../../${cfg.id}/manual.json`, import.meta.url), 'utf8')) as { pages: { head: string; html: string }[] })
        .pages;
      const hall = pages.findIndex((p) => p.head === `Level 2: ${cfg.level.title}`);
      expect(pages[hall + 1].html).toBe(hallMadePage(cfg));
    });

  it('names each stage and its own B-or-better count', () => {
    for (const c of CEREMONIES) {
      const html = honorsPage({ id: c.id });
      expect(html).toContain(`Honors in ${c.stage}`);
      expect(html).toContain(`a B or better in ${needed(c)} of the ${stageGames(c).length}`);
      for (const other of CEREMONIES) if (other !== c) expect(html).not.toContain(`Honors in ${other.stage}<`);
    }
    expect(honorsPage({ id: DIPLOMA.id })).toContain('all six stages');
  });
});
