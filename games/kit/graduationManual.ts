// Writes the arrival and hall pages, questions, Welcome and honors into each graduation's
// manual.json (run it again after changing a nod's words, a game's list or the unlock rule in web/src/project/ceremonies.ts:
// it replaces its pages and the shared suggestions before writing them again).
//   cd web && npx vite-node ../games/kit/graduationManual.ts
// The arrival is level 1 (scene 2) and the hall level 2 (scene 3); the pages and "How do I...?" entries of the
// hall (written when it was the only level) are renumbered.
import { readFileSync, writeFileSync } from 'node:fs';
import { arrivalLayout } from './starter/graduationArrive';
import { hallMadePage, hallPage, honorsPage, welcomePage } from './starter/graduationManualPages';

import { cfg as basics } from '../graduation-basics/src/config';
import { cfg as moving } from '../graduation-moving/src/config';
import { cfg as heroes } from '../graduation-heroes/src/config';
import { cfg as story } from '../graduation-story/src/config';
import { cfg as wiring } from '../graduation-wiring/src/config';
import { cfg as blocks } from '../graduation-blocks/src/config';
import { cfg as diploma } from '../graduation-diploma/src/config';

const GAMES = { basics, moving, heroes, story, wiring, blocks, diploma };
const MARK = 'arrive';

interface Page {
  head: string;
  html: string;
  from?: string;
}
interface Ask {
  id: string;
  q: string;
  scene: number;
  x: number;
  y: number;
  level: number;
}
interface Manual {
  title: string;
  pages: Page[];
  howDoI: Ask[];
}

const titleOf = (course: string): string => (JSON.parse(readFileSync(new URL(`../${course}/about.json`, import.meta.url), 'utf8')) as { title: string }).title;

for (const [id, cfg] of Object.entries(GAMES)) {
  const dir = `../graduation-${id}`;
  const file = new URL(`${dir}/manual.json`, import.meta.url);
  const manual = JSON.parse(readFileSync(file, 'utf8')) as Manual;
  const { placed } = arrivalLayout(cfg.arrive.nods);

  // the hall is level 2 now: take back what an earlier run wrote, then renumber once
  manual.pages = manual.pages.filter((p) => p.from !== MARK);
  manual.howDoI = manual.howDoI.filter((h) => !h.id.startsWith('arrive-'));
  const hallWasFirst = manual.pages.some((p) => p.head.startsWith('Level 1:'));
  if (hallWasFirst) {
    for (const p of manual.pages)
      if (p.head.startsWith('Level 1:')) [p.head, p.html] = [p.head.replace('Level 1:', 'Level 2:'), p.html.replace('<h1>Level 1:', '<h1>Level 2:')];
    for (const h of manual.howDoI) Object.assign(h, { scene: 3, level: 2 });
  }
  manual.pages.find((p) => p.head === 'Welcome')!.html = welcomePage(cfg);
  manual.pages.find((p) => p.head === 'What the honors mean')!.html = honorsPage(cfg);
  const hall = manual.pages.findIndex((p) => p.head.startsWith('Level 2:'));
  manual.pages[hall] = { head: `Level 2: ${cfg.level.title}`, html: hallPage(cfg) };
  manual.pages[hall + 1] = { head: 'How this level is made', html: hallMadePage(cfg) };
  manual.pages.find((p) => p.head === 'Make it yours')!.html =
    '<h1>Make it yours</h1><ul><li>Change the words on a sign or the banner in the blocks editor.</li><li>Change a friend’s animation times to make the crowd clap in step. Does it look better or worse?</li><li>Draw a new person in the <b>friend.mia</b> blocks and put them in the room.</li><li>Move the lectern, or put a second scroll on the stage.</li></ul><p>The home page’s <b>Starters</b> tab has more small games like this one.</p>';
  manual.pages.find((p) => p.head === 'What it cannot do')!.html =
    '<h1>What it cannot do</h1><ul><li>A DOS game cannot ask your name, so the honors here do not have one. It says what you did.</li><li>The crowd claps all the time. A block’s animation runs on its own clock; it cannot wait until you walk past.</li><li>A block’s loop is the same everywhere it is on the map, so copies of one friend’s body would clap together.</li></ul>';

  const course = (p: (typeof placed)[number]): string => `Course ${p.course ?? ''}, ${titleOf(p.nod.course)}`.replace(' ,', ',');
  const level = `<h1>Level 1: ${cfg.arrive.title}</h1><p>${cfg.arrive.hint} You start on the path with a welcome sign beside you, and the doors are at the far end. Along the way are ${placed.length} small moments. Each one is a nod to a Starter you took, and each has a sign that gives its course number. Nothing here hurts, and nothing can trap you: every climb has a way back down.</p><ul>${placed.map((p) => `<li><b>${course(p)}.</b> ${p.nod.note}</li>`).join('')}</ul><p>Walk through the doors under the banner to go inside.</p>`;
  const made = `<h1>How the arrival is made</h1><ul><li><b>The path.</b> Open <b>arrive.map</b> in the map editor. The path is a row of solid <b>paving</b> blocks over two rows of <b>dirt</b>. The trees, banner poles and the hall's front are plain blocks you walk in front of; the hedge at each end is solid. This level has its own block set, <b>arrive.bbl</b>, beside the hall's <b>grad.bbl</b>: open <b>grad.gam</b> in the scenes editor and look at the block slot of each scene.</li>${placed.map((p) => `<li><b>${course(p)}.</b> ${p.nod.made}</li>`).join('')}</ul>`;
  const at = manual.pages.findIndex((p) => p.head.startsWith('Level 2:'));
  manual.pages.splice(at, 0, { head: `Level 1: ${cfg.arrive.title}`, html: level, from: MARK }, { head: 'How this level is made', html: made, from: MARK });
  // a Starter lists 3 to 6 questions: three from the arrival's nods (the first three) and the hall's first three
  manual.howDoI = manual.howDoI.slice(0, 3);
  manual.howDoI.unshift(...placed.slice(0, 3).map((p) => ({ id: `arrive-${p.nod.id}`, q: p.nod.how, scene: 2, x: p.x + 5, y: 8, level: 1 })));
  writeFileSync(file, `${JSON.stringify(manual, null, 2)}\n`);
  console.log(`graduation-${id}: arrival page and ${manual.howDoI.length} questions`);
}
