// "Already done?" before a brief: `npm run already -- [--code] <words...>` prints the best 10 matches, with dates, among
//   commits   subjects and bodies on origin/develop (git log -i --grep, one search per word)
//   notes     .for-lewis/research/**/*.md, by path, title and headings (the folder is git-ignored, so it is
//             looked for here and in the main checkout; symlinks, dot folders and node_modules are skipped, and
//             the folder itself must resolve to this worktree's or the main checkout's own research folder)
//   code      only with --code: tracked files (git grep -i -n; a line with several words counts once), the most
//             distinct words first. Off by default, since it names files (staged ones too) beyond those two sources.
// A hit that matches more of your words ranks higher; ties go to the newer one. No dependencies.
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/** Search words: lowercased, 3+ characters, no repeats. */
export function searchWords(args) {
  return [...new Set(args.flatMap((a) => a.toLowerCase().split(/[^a-z0-9_.-]+/)).filter((w) => w.length >= 3))];
}

/** Commits hit by any word, best first: `hits` maps a word to [{ hash, date, subject }]. */
export function rankCommits(hits) {
  const by = new Map();
  for (const [word, list] of Object.entries(hits)) {
    for (const c of list) {
      const e = by.get(c.hash) ?? { ...c, words: [] };
      e.words.push(word);
      by.set(c.hash, e);
    }
  }
  return [...by.values()].sort((a, b) => b.words.length - a.words.length || (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/** Files hit by any word, best first: `hits` maps a word to { file: [line numbers] }. A line that matches
 *  several words counts once. */
export function rankFiles(hits) {
  const by = new Map();
  for (const [word, files] of Object.entries(hits)) {
    for (const [file, nums] of Object.entries(files)) {
      const e = by.get(file) ?? { file, words: [], seen: new Set() };
      e.words.push(word);
      for (const n of nums) e.seen.add(n);
      by.set(file, e);
    }
  }
  return [...by.values()]
    .map(({ seen, ...e }) => ({ ...e, lines: seen.size }))
    .sort((a, b) => b.words.length - a.words.length || b.lines - a.lines || (a.file < b.file ? -1 : 1));
}

/** How well a note matches: a word in its path or title counts 3, in another heading 1, and each distinct word 10. */
export function scoreNote({ path, title, headings }, words) {
  let score = 0;
  let distinct = 0;
  for (const w of words) {
    const top = path.toLowerCase().includes(w) || title.toLowerCase().includes(w);
    const head = headings.some((h) => h.toLowerCase().includes(w));
    if (top || head) distinct++;
    score += (top ? 3 : 0) + (head ? 1 : 0);
  }
  return distinct ? distinct * 10 + score : 0;
}

function git(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

function commitHits(words, cwd) {
  const ref = 'origin/develop';
  const hits = {};
  for (const w of words) {
    const out = git(['log', ref, '-i', '-F', `--grep=${w}`, '-n', '300', '--date=short', '--format=%h\t%ad\t%s'], cwd);
    hits[w] = out
      .split('\n')
      .filter(Boolean)
      .map((l) => {
        const [hash, date, ...s] = l.split('\t');
        return { hash, date, subject: s.join('\t') };
      });
  }
  return hits;
}

function fileHits(words, cwd) {
  const counts = {};
  for (const w of words) {
    counts[w] = {};
    let out = '';
    try {
      out = git(['grep', '-i', '-I', '-F', '-n', '-e', w, '--', '.', ':!package-lock.json', ':!*.json', ':!*.lock', ':!code', ':!cd', ':!runtime'], cwd);
    } catch {
      continue; // no match: git grep exits 1
    }
    for (const l of out.split('\n').filter(Boolean)) {
      const m = /^(.*?):(\d+):/.exec(l); // path:line:text
      if (m) (counts[w][m[1]] ??= []).push(Number(m[2]));
    }
  }
  return counts;
}

/** Splits the command line into the --code flag and the search words. */
export function parseArgs(args) {
  return { code: args.includes('--code'), words: searchWords(args.filter((a) => a !== '--code')) };
}

function real(p) {
  try {
    return realpathSync(p);
  } catch {
    return undefined;
  }
}

/** The research folder to read, or undefined. `top` is this worktree, `main` the main checkout. The folder must
 *  resolve to `research` directly inside a trusted .for-lewis: the main checkout's (the shared folder, which may
 *  itself be a link) or this worktree's, when that is a real folder or a link to the same shared folder. A
 *  `research` that is a link elsewhere is refused, so it can't expose another folder's notes. */
export function researchDir(top, main) {
  const shared = real(join(main, '.for-lewis'));
  const trusted = new Set(shared ? [join(shared, 'research')] : []);
  const own = join(top, '.for-lewis');
  const ownReal = real(own);
  if (ownReal && (!lstatSync(own).isSymbolicLink() || ownReal === shared)) trusted.add(join(ownReal, 'research'));
  for (const root of [top, main]) {
    const d = join(root, '.for-lewis', 'research');
    if (!existsSync(d)) continue;
    const r = real(d);
    return r && trusted.has(r) && statSync(r).isDirectory() ? d : null;
  }
  return undefined;
}

function notes(dir) {
  const out = [];
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const n = e.name;
      const p = join(d, n);
      // Symlinks (some dangle) and copied package trees are not notes.
      if (e.isDirectory() && n !== 'node_modules' && !n.startsWith('.')) walk(p);
      else if (e.isFile() && n.endsWith('.md')) {
        const lines = readFileSync(p, 'utf8')
          .split('\n')
          .filter((l) => /^#{1,4} /.test(l))
          .map((l) => l.replace(/^#+ /, ''));
        out.push({ path: relative(dir, p), title: lines[0] ?? '', headings: lines.slice(1), date: statSync(p).mtime.toISOString().slice(0, 10) });
      }
    }
  };
  walk(dir);
  return out;
}

function main() {
  const { code, words } = parseArgs(process.argv.slice(2));
  if (!words.length) {
    console.error('Usage: npm run already -- [--code] <words...>   (words of 3+ characters)');
    console.error('Searches commits on origin/develop and .for-lewis/research notes; --code also searches tracked files.');
    process.exit(2);
  }
  const cwd = process.cwd();
  console.log(`Searching for: ${words.join(', ')}\n`);

  console.log('Commits on origin/develop:');
  const commits = rankCommits(commitHits(words, cwd)).slice(0, 10);
  for (const c of commits) console.log(`  ${c.date} ${c.hash} [${c.words.length}/${words.length}] ${c.subject.slice(0, 110)}`);
  if (!commits.length) console.log('  none');

  if (code) {
    console.log('\nCode (tracked files):');
    const files = rankFiles(fileHits(words, cwd)).slice(0, 10);
    for (const f of files) {
      const date = git(['log', '-1', '--date=short', '--format=%ad', '--', f.file], cwd).trim();
      console.log(`  ${date} ${f.file} [${f.words.length}/${words.length}, ${f.lines} ${f.lines === 1 ? 'line' : 'lines'}]`);
    }
    if (!files.length) console.log('  none');
  }

  console.log('\nResearch notes (.for-lewis/research):');
  const top = git(['rev-parse', '--show-toplevel'], cwd).trim();
  const dir = researchDir(top, dirname(resolve(cwd, git(['rev-parse', '--git-common-dir'], cwd).trim())));
  if (dir === null) console.log('  skipped: the research folder resolves outside this worktree and the main checkout');
  else if (!dir) console.log('  folder not found');
  else {
    const ranked = notes(dir)
      .map((n) => ({ ...n, score: scoreNote(n, words) }))
      .filter((n) => n.score)
      .sort((a, b) => b.score - a.score || (a.date < b.date ? 1 : -1))
      .slice(0, 10);
    for (const n of ranked) console.log(`  ${n.date} ${n.path}${n.title ? ` - ${n.title.slice(0, 80)}` : ''}`);
    if (!ranked.length) console.log('  none');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
