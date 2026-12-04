// A graduation manual's Welcome and "What the honors mean" pages, made from its config and the unlock rules in
// web/src/project/ceremonies.ts, so the stage, its groups and the B-or-better count can't drift from what the
// app enforces. graduationManual.ts writes them into manual.json; graduationManualPages.test.ts checks they match.
import { CEREMONIES, DIPLOMA, certificateTitle, courseNumber, needed, stageGames } from '../../../web/src/project/ceremonies';
import type { Graduation } from './graduationConfig';

/** "A", "A and B", "A, B and C". */
const andList = (xs: string[]): string => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

const isDiploma = (cfg: Pick<Graduation, 'id'>): boolean => cfg.id === DIPLOMA.id;

/** The Welcome page: which stage the game closes, its two levels from the config, the keys. */
export function welcomePage(cfg: Pick<Graduation, 'id' | 'stage' | 'groups' | 'arrive' | 'level'>): string {
  const diploma = isDiploma(cfg);
  const title = diploma ? DIPLOMA.stage : `Graduation: ${cfg.stage}`;
  const before = diploma
    ? 'You have earned the honors of every stage; now the helpers of every stage and friends from all over are in the hall, Doc Leo is on the stage, and your diploma is on the lectern.'
    : `You have been through ${andList(cfg.groups)}; now the helpers who led those Starters are in the hall, Doc Leo is on the stage, and your honors are on the lectern.`;
  return `<h1>Welcome</h1><p><b>${title}</b> is a Starter of a different kind. It is a short walk, not a lesson. ${before}</p><p>It takes a couple of minutes. Play it first, then open it in Game-Maker (<b>Edit a copy</b> on the home page keeps the original safe) and read the pages below.</p><p>There are two levels. First, <b>${cfg.arrive.title}</b>: ${cfg.arrive.hint} Along the way are a few small nods to lessons you took. Then <b>${cfg.level.title}</b>: ${cfg.level.hint}</p><h2>The keys</h2><p><kbd>Left</kbd> and <kbd>Right</kbd> walk, <kbd>Space</kbd> hops, and <kbd>Up</kbd> and <kbd>Down</kbd> climb a ladder. There is nothing to fight and nothing that hurts. Walk into the scroll on the lectern and the game ends with your ${diploma ? 'diploma' : 'honors'}.</p>`;
}

const TRANSCRIPT =
  '<p>On the home page’s <b>Starters</b> tab, the <b>Transcript</b> button lists every course with your grade, and its <b>Honors</b> tab shows the honors you have.</p>';

/** "What the honors mean": the stage's groups and skills and how it opens. */
export function honorsPage(cfg: Pick<Graduation, 'id'>): string {
  const head = '<h1>What the honors mean</h1>';
  if (isDiploma(cfg))
    return `${head}<p><b>${DIPLOMA.stage}</b> comes after the six graduations. It opens when you have earned the honors of all six stages: ${andList(CEREMONIES.map((c) => `<b>${certificateTitle(c)}</b>`))}. Finish this game and the diploma is yours. With a B or better in every course it reads Highest Honors, and with an A in every course, a perfect 4.0.</p>${TRANSCRIPT}`;
  const c = CEREMONIES.find((x) => x.id === cfg.id);
  if (!c) throw new Error(`${cfg.id} is not a graduation in ceremonies.ts`);
  const courses = stageGames(c);
  return `${head}<p>A graduation comes after a group of Starters and gives you honors for what they taught. <b>${certificateTitle(c)}</b> is for ${andList(c.groups.map((g) => `<b>${g}</b>`))}, ${courses.length} courses numbered ${courseNumber(courses[0])} to ${courseNumber(courses[courses.length - 1])}. Its certificate names what you learned: ${c.skills}.</p><p>You do not have to finish every one. The graduation opens when you have a B or better in ${needed(c)} of the ${courses.length}. Finishing a Starter counts as an A.</p>${TRANSCRIPT}`;
}
