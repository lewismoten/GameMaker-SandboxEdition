// Performance budgets: a scratch production build, previewed on a port of its own, measured with
// perfTrace.ts (per page) and perfTasks.ts --budget 1 (per click at 4x CPU slowdown), once per
// network profile. "fast" (an unrestricted network) budgets bytes, requests and INP; "4g" (DevTools'
// 4G figures, same pages and clicks) budgets page LCP and ready times and each click's ready time,
// so what only drags on mobile data is caught. Prints budget, measured and delta per item and exits
// 1 when anything is over. Budgets are in perfBudgets.json; --update rewrites them on purpose (a
// reviewed diff), and --only fast|4g measures (and rewrites) one profile, leaving the other alone.
//   npm run verify:perf [-- --update [--runs 3]] [--only fast|4g] [--port 5190] [--dist <existing scratch build>]
// Never uses 5173.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { arg } from './perfLib';

const FILE = resolve('scripts/perfBudgets.json');
const PAGES = ['home', 'editor map', 'desk', 'library', 'dos.html', 'play.html blaster'];
// the options each profile passes to perfTrace.ts and perfTasks.ts (the clicks run at 4x CPU in both)
const PROFILES = { fast: [], '4g': ['--network', '4g'] } as const;
type Profile = keyof typeof PROFILES;
const update = process.argv.includes('--update');
if (!update && process.argv.includes('--runs')) throw new Error('--runs requires --update');
// verify:perf sets the conditions itself; a --network or --throttle here would be silently ignored
for (const o of ['--network', '--throttle']) if (process.argv.includes(o)) throw new Error(`${o} is not an option of verify:perf: use --only fast|4g`);
const only = arg('only');
if (process.argv.includes('--only') && !(only && only in PROFILES)) throw new Error(`--only requires ${Object.keys(PROFILES).join(' or ')}`);
const runs = Number(arg('runs') ?? (update ? 3 : 1));
const vite = resolve('../node_modules/vite/bin/vite.js');
const viteNode = resolve('../node_modules/vite-node/vite-node.mjs');

interface Budgets {
  about?: string;
  pages: Record<string, { kb: number; requests: number }>;
  clicks: Record<string, { inpMs: number }>;
  '4g'?: {
    about: string;
    pages: Record<string, { lcpMs: number; readyMs: number }>;
    clicks: Record<string, { readyMs: number }>;
  };
}
interface Sample {
  pages: Record<string, { kb: number; requests: number; lcpMs: number; readyMs: number }>;
  clicks: Record<string, { inpMs: number; readyMs: number }>;
}
// one budgeted figure: its row name in the table (and key in a flat map), its unit and where it sits in a Budgets
interface Item {
  name: string;
  unit: string;
  get: (b: Budgets) => number | undefined;
}

// another agent's preview may already hold a port, and perfLib would then measure *its* build:
// take the first free one of 5190-5196
const free = (p: number) =>
  new Promise<boolean>((done) => {
    const srv = createServer();
    srv.once('error', () => done(false));
    srv.listen(p, () => srv.close(() => done(true)));
  });
let port = arg('port') ?? '';
for (let p = 5190; !port && p <= 5196; p++) if (await free(p)) port = String(p);
if (!port) throw new Error('No free port in 5190-5196: another preview is running.');

const scratch = mkdtempSync(join(tmpdir(), 'gm-perf-'));
const dist = arg('dist') ?? join(scratch, 'dist');

function run(args: string[], env: NodeJS.ProcessEnv = process.env) {
  const r = spawnSync('nice', ['-n', '15', process.execPath, ...args], { stdio: ['ignore', 'ignore', 'inherit'], env });
  if (r.status !== 0) throw new Error(`failed: ${args.slice(0, 3).join(' ')}`);
}
const newest = (dir: string, prefix: string) => {
  const f = readdirSync(dir)
    .filter((n) => n.startsWith(prefix))
    .sort()
    .pop();
  if (!f) throw new Error(`no ${prefix} report`);
  return JSON.parse(readFileSync(join(dir, f), 'utf8'));
};
function once(profile: Profile): Sample {
  const out = mkdtempSync(join(scratch, 'out-'));
  const net = PROFILES[profile];
  run([viteNode, 'scripts/perfTrace.ts', '--dist', dist, '--port', port, '--only', PAGES.join(','), ...net, '--out', out]);
  const sample: Sample = { pages: {}, clicks: {} };
  for (const r of newest(out, 'trace-').rows as ({ page: string } & Sample['pages'][string])[])
    sample.pages[r.page] = { kb: r.kb, requests: r.requests, lcpMs: r.lcpMs, readyMs: r.readyMs };
  run([viteNode, 'scripts/perfTasks.ts', '--dist', dist, '--port', port, '--throttle', '4', ...net, '--budget', '1', '--out', out]);
  // only the steps that are one key click (a tab, a box): page loads and leaving are not INP
  for (const s of newest(out, 'tasks-').steps as { step: string; inpMs: number; readyMs: number }[])
    if (/: tab |box$/.test(s.step)) sample.clicks[s.step] = { inpMs: s.inpMs, readyMs: s.readyMs };
  return sample;
}

/** The figures a profile budgets, for the pages and clicks named in `b` (a budget file, or a sample shaped like one). */
function items(profile: Profile, b: Budgets): Item[] {
  if (profile === 'fast')
    return [
      ...Object.keys(b.pages).flatMap((p) => [
        { name: `${p}: bytes`, unit: 'KB', get: (x: Budgets) => x.pages[p]?.kb },
        { name: `${p}: requests`, unit: 'req', get: (x: Budgets) => x.pages[p]?.requests },
      ]),
      ...Object.keys(b.clicks).map((c) => ({ name: `${c}: INP`, unit: 'ms', get: (x: Budgets) => x.clicks[c]?.inpMs })),
    ];
  const g = b['4g'] ?? { pages: {}, clicks: {} };
  return [
    ...Object.keys(g.pages).flatMap((p) => [
      { name: `4G ${p}: LCP`, unit: 'ms', get: (x: Budgets) => x['4g']?.pages[p]?.lcpMs },
      { name: `4G ${p}: ready`, unit: 'ms', get: (x: Budgets) => x['4g']?.pages[p]?.readyMs },
    ]),
    ...Object.keys(g.clicks).map((c) => ({ name: `4G ${c}: ready`, unit: 'ms', get: (x: Budgets) => x['4g']?.clicks[c]?.readyMs })),
  ];
}
/** A sample as a Budgets of the profile, so items() reads both alike. */
const asBudgets = (profile: Profile, s: Sample): Budgets => {
  const map = <T, U>(o: Record<string, T>, f: (v: T) => U) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v)]));
  if (profile === 'fast') return { pages: map(s.pages, (p) => ({ kb: p.kb, requests: p.requests })), clicks: map(s.clicks, (c) => ({ inpMs: c.inpMs })) };
  return {
    pages: {},
    clicks: {},
    '4g': { about: '', pages: map(s.pages, (p) => ({ lcpMs: p.lcpMs, readyMs: p.readyMs })), clicks: map(s.clicks, (c) => ({ readyMs: c.readyMs })) },
  };
};

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const ABOUT =
  'Written by npm run verify:perf -- --update. Bytes and requests: median of the runs plus 10%. INP at 4x CPU slowdown: median plus 50% or 80 ms, whichever is more (timings swing; a failing click is measured twice).';
const ABOUT_4G =
  "Written by npm run verify:perf -- --update. The same pages and clicks on DevTools' 4G network (9 Mbit/s, 170 ms): page LCP and ready at full CPU speed, a click's ready (until 600 ms without a long task, so it includes what the click downloads) at 4x CPU slowdown. Median of the runs plus 50% or 1000 ms (pages) or 300 ms (clicks), whichever is more (timings swing; anything over is measured twice).";

try {
  const file = JSON.parse(readFileSync(FILE, 'utf8')) as Budgets;
  // checking measures each profile the file budgets; updating measures both unless --only names one
  const profiles = (Object.keys(PROFILES) as Profile[]).filter((p) => (only ? p === only : update || items(p, file).length));
  if (!arg('dist')) {
    console.log('Building a scratch production bundle...');
    // vite-node sets NODE_ENV=development, which would build an unminified bundle twice the size
    run([vite, 'build', '--outDir', dist, '--emptyOutDir'], { ...process.env, NODE_ENV: 'production' });
  }
  const samples = new Map<Profile, Sample[]>(profiles.map((p) => [p, []]));
  for (let i = 0; i < runs; i++)
    for (const p of profiles) {
      console.log(`Measuring ${p} (run ${i + 1} of ${runs})...`);
      samples.get(p)?.push(once(p));
    }

  if (update) {
    const b: Budgets = { about: file.about ?? ABOUT, pages: file.pages, clicks: file.clicks, ...(file['4g'] ? { '4g': file['4g'] } : {}) };
    const fast = samples.get('fast');
    if (fast) {
      b.about = ABOUT;
      b.pages = {};
      b.clicks = {};
      for (const p of Object.keys(fast[0].pages)) {
        const kb = fast.map((s) => s.pages[p].kb);
        const rq = fast.map((s) => s.pages[p].requests);
        b.pages[p] = { kb: Math.ceil(median(kb) * 1.1), requests: Math.ceil(median(rq) * 1.1) };
        console.log(`${p}: KB ${kb.join('/')}  requests ${rq.join('/')}`);
      }
      for (const c of Object.keys(fast[0].clicks)) {
        const v = fast.map((s) => s.clicks[c]?.inpMs ?? 0);
        const m = median(v);
        // spreads seen on this Mac: 0-290 ms between runs, once 1.5 s; the check measures a failing click twice, which
        // drops such outliers, so the margin only covers the ordinary swing: 50% or 80 ms over the median, whichever is more
        b.clicks[c] = { inpMs: Math.ceil(Math.max(1.5 * m, m + 80)) };
        console.log(`${c}: INP ${v.join('/')}`);
      }
    }
    const g4 = samples.get('4g');
    if (g4) {
      const g: NonNullable<Budgets['4g']> = { about: ABOUT_4G, pages: {}, clicks: {} };
      // 4G page times swing more than bytes (ready waits out every long task): half again, or a second, over the median
      const margin = (xs: number[], floor: number) => Math.ceil(Math.max(1.5 * median(xs), median(xs) + floor));
      for (const p of Object.keys(g4[0].pages)) {
        const lcp = g4.map((s) => s.pages[p].lcpMs);
        const ready = g4.map((s) => s.pages[p].readyMs);
        g.pages[p] = { lcpMs: margin(lcp, 1000), readyMs: margin(ready, 1000) };
        console.log(`4G ${p}: LCP ${lcp.join('/')}  ready ${ready.join('/')}`);
      }
      for (const c of Object.keys(g4[0].clicks)) {
        const ready = g4.map((s) => s.clicks[c]?.readyMs ?? 0);
        g.clicks[c] = { readyMs: margin(ready, 300) };
        console.log(`4G ${c}: ready ${ready.join('/')}`);
      }
      b['4g'] = g;
    }
    writeFileSync(FILE, JSON.stringify(b, null, 2) + '\n');
    console.log(`Wrote ${FILE}`);
  } else {
    let over = 0;
    const rows: string[][] = [['item', 'budget', 'measured', 'delta']];
    const row = (it: Item, b: Budgets, measured: number | undefined): string[] => {
      const budget = it.get(b) ?? 0;
      if (measured === undefined) {
        over++;
        return [it.name, `${budget} ${it.unit}`, 'not measured', 'OVER'];
      }
      const bad = measured > budget;
      if (bad) over++;
      return [it.name, `${budget} ${it.unit}`, `${measured} ${it.unit}`, `${measured - budget >= 0 ? '+' : ''}${measured - budget}${bad ? '  OVER' : ''}`];
    };
    for (const p of profiles) {
      const list = items(p, file);
      const sample = asBudgets(p, samples.get(p)?.[0] ?? { pages: {}, clicks: {} });
      const measured = new Map(list.map((it) => [it.name, it.get(sample)]));
      // timings and the home page's idle prefetch (59 requests, sometimes 76) swing with the machine's load:
      // when anything is over, measure the profile once more and the lower figure of the two counts
      if (list.some((it) => (measured.get(it.name) ?? 0) > (it.get(file) ?? 0))) {
        console.log(`Something is over the ${p} budget: measuring once more...`);
        const again = asBudgets(p, once(p));
        for (const it of list) {
          const v = Math.min(measured.get(it.name) ?? Infinity, it.get(again) ?? Infinity);
          measured.set(it.name, v === Infinity ? undefined : v);
        }
      }
      for (const it of list) rows.push(row(it, file, measured.get(it.name)));
    }
    const w = [0, 1, 2, 3].map((i) => Math.max(...rows.map((r) => r[i].length)));
    for (const r of rows) console.log(r.map((c, i) => c.padEnd(w[i])).join('  '));
    console.log(over ? `\n${over} over budget. If the change is deliberate: npm run verify:perf -- --update, and review the diff.` : '\nWithin budget.');
    process.exitCode = over ? 1 : 0;
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
