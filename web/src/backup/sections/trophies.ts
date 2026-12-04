// The score trophies: each game's best final score, the total of every play's points and the
// count of plays (scoreTrophies/scores.ts, a file in the saves store), and EGG.EXE's trophy
// overrides. Merge keeps the higher of each score and count; an override set here stays.
import { localOf, SITE_SAVE_IDS } from '../inventory';
import { FILE, parseScores, type ScoreRecord } from '../../scoreTrophies/scores';
import { FILE as MONEY_FILE, parseMoney } from '../../fortKnox/money';
import { mergeSafe, parseSafe, SAFE_FILE } from '../../fortKnox/store';
import { describeKeys, fileMap, fillGaps, injectLocal, isRecord, need, plural, stringMap, type Section } from './types';

interface TrophiesPayload {
  files: Record<string, Uint8Array>;
  local: Record<string, string>;
}

function higher(a: ScoreRecord, b: ScoreRecord): ScoreRecord {
  const best = { ...a.best };
  for (const [g, s] of Object.entries(b.best)) if (s > (best[g] ?? -1)) best[g] = s;
  return { best, total: Math.max(a.total, b.total), plays: Math.max(a.plays, b.plays) };
}

/** The newest cash amount is unknowable after an offline merge; retain both sets by the user's choice. */
function moneyOf(mine: Record<string, Uint8Array>, theirs: Record<string, Uint8Array>, prefer: 'mine' | 'theirs' | undefined): Uint8Array | undefined {
  const a = parseMoney(mine[MONEY_FILE]);
  const b = parseMoney(theirs[MONEY_FILE]);
  if (!Object.keys(a).length && !Object.keys(b).length) return undefined;
  const merged = prefer === 'theirs' ? { ...a, ...b } : { ...b, ...a };
  return new TextEncoder().encode(JSON.stringify(merged));
}

export const trophies: Section<TrophiesPayload> = {
  id: 'trophies',
  title: 'Score trophies',
  short: 'Score trophies',
  description: 'Your best scores, all points and Teddy’s saved leftover game money, for the desk’s trophies and Teddy’s Forte Locks toy safe.',
  unit: ['best score', 'best scores'],
  extract: (w) => ({
    files: { ...((w.stores.saves[SITE_SAVE_IDS.scores] as Record<string, Uint8Array> | undefined) ?? {}) },
    local: localOf('trophies', w.local),
  }),
  count: (p) => Math.max(Object.keys(parseScores(p.files[FILE]).best).length, Object.keys(parseMoney(p.files[MONEY_FILE])).length),
  validate(raw) {
    need(isRecord(raw), 'score trophies');
    return { files: fileMap(raw.files, 'score trophies'), local: stringMap(raw.local ?? {}, 'score trophies', 'trophies') };
  },
  merge(mine, theirs, ctx) {
    const local = fillGaps(mine.local, theirs.local, ctx.prefer);
    const files = { ...mine.files, ...theirs.files };
    if (theirs.files[FILE]) files[FILE] = new TextEncoder().encode(JSON.stringify(higher(parseScores(mine.files[FILE]), parseScores(theirs.files[FILE]))));
    const money = moneyOf(mine.files, theirs.files, ctx.prefer);
    if (money) files[MONEY_FILE] = money;
    if (mine.files[SAFE_FILE] && theirs.files[SAFE_FILE])
      files[SAFE_FILE] = new TextEncoder().encode(JSON.stringify(mergeSafe(parseSafe(mine.files[SAFE_FILE]), parseSafe(theirs.files[SAFE_FILE]))));
    return { files, local };
  },
  inject(w, mine, next) {
    if (Object.keys(next.files).length) w.stores.saves[SITE_SAVE_IDS.scores] = { ...next.files };
    else delete w.stores.saves[SITE_SAVE_IDS.scores];
    injectLocal(w, mine.local, next.local);
  },
  describe(mine, next) {
    const a = parseScores(mine.files[FILE]);
    const b = parseScores(next.files[FILE]);
    const games = Object.keys(b.best).filter((g) => b.best[g] !== a.best[g]);
    const added = games.filter((g) => !(g in a.best)).length;
    const raised = games.filter((g) => g in a.best && b.best[g] > a.best[g]).length;
    const lowered = games.length - added - raised;
    const dropped = Object.keys(a.best).filter((g) => !(g in b.best)).length;
    const out: string[] = [];
    if (added) out.push(`Adds ${plural(added, this.unit)}`);
    if (raised) out.push(`Raises ${plural(raised, this.unit)}`);
    if (lowered) out.push(`Lowers ${plural(lowered, this.unit)}`);
    if (dropped) out.push(`Removes ${plural(dropped, this.unit)}`);
    if (b.total !== a.total) out.push(`Total points ${a.total.toLocaleString('en-US')} → ${b.total.toLocaleString('en-US')}`);
    const money = Object.keys(parseMoney(next.files[MONEY_FILE])).length;
    if (money) out.push(`Keeps money left from ${plural(money, ['winning game', 'winning games'])}`);
    return [...out, ...describeKeys(mine.local, next.local, ['trophy override', 'trophy overrides'])];
  },
};
