// Time the suite to refresh the fast-test exclusions, or check their names without running tests.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';

const LIMIT = 50;
const web = join(__dirname, '..');
const manifest = join(web, 'test/slowTests.json');
const fileKey = (path: string) => relative(web, path).split('\\').join('/');
const env = { ...process.env, GM_FAST_TESTS: '' };

interface Result {
  name: string;
  assertionResults: { ancestorTitles: string[]; title: string; duration?: number | null }[];
}

function checkNames(out: string) {
  const { tests } = JSON.parse(readFileSync(manifest, 'utf8')) as { tests: Record<string, string[]> };
  const files = Object.keys(tests)
    .map((file) => join(web, file))
    .filter((file) => existsSync(file));
  const current = new Map<string, Set<string>>();
  if (files.length) {
    // Static collection leaves placeholders in it.each names. Runtime collection expands the rows.
    execFileSync('npx', ['vitest', 'list', '--no-static-parse', '--passWithNoTests', `--json=${out}`, ...files], { cwd: web, env, stdio: 'inherit' });
    for (const { file, name } of JSON.parse(readFileSync(out, 'utf8')) as { file: string; name: string }[]) {
      const key = fileKey(file);
      if (!current.has(key)) current.set(key, new Set());
      current.get(key)!.add(name);
    }
  }
  let missing = 0;
  for (const [file, names] of Object.entries(tests)) {
    for (const name of names) {
      if (current.get(file)?.has(name)) continue;
      console.error(`${file} > ${name}`);
      missing++;
    }
  }
  console.log(`${missing} stored slow test names missing from the current collection.`);
  if (missing) process.exitCode = 1;
}

function refresh(out: string) {
  // Data-driven names need not become tracked case names; classify their complete file instead.
  const unlistedLabels = readdirSync(join(web, '../games'), { withFileTypes: true }).flatMap((entry) => {
    if (!entry.isDirectory()) return [];
    try {
      const about = JSON.parse(readFileSync(join(web, '../games', entry.name, 'about.json'), 'utf8')) as { secret?: boolean; title?: unknown };
      return about.secret ? [entry.name, typeof about.title === 'string' ? about.title : ''].filter(Boolean).map((name) => name.toLowerCase()) : [];
    } catch {
      return [];
    }
  });
  try {
    execFileSync('npx', ['vitest', 'run', '--reporter=json', `--outputFile=${out}`], { cwd: web, env, stdio: 'ignore' });
  } catch {
    // A failing test still writes the report; its times count the same.
  }
  const files: Record<string, number> = {};
  const tests: Record<string, string[]> = {};
  const { testResults } = JSON.parse(readFileSync(out, 'utf8')) as { testResults: Result[] };
  for (const f of testResults.sort((a, b) => fileKey(a.name).localeCompare(fileKey(b.name)))) {
    const file = fileKey(f.name);
    const slow = f.assertionResults.filter((a) => (a.duration ?? 0) > LIMIT).map((a) => [...a.ancestorTitles, a.title].join(' > '));
    if (!slow.length) continue;
    if (slow.length === f.assertionResults.length || slow.some((name) => unlistedLabels.some((label) => name.toLowerCase().includes(label)))) {
      files[file] = f.assertionResults.length;
    } else tests[file] = slow;
  }
  writeFileSync(manifest, `${JSON.stringify({ limitMs: LIMIT, files, tests }, null, 2)}\n`);
  console.log(`${Object.keys(files).length} files and ${Object.values(tests).flat().length} more tests over ${LIMIT} ms`);
}

const dir = mkdtempSync(join(tmpdir(), 'slow-tests-'));
try {
  const out = join(dir, 'vitest.json');
  if (process.argv.includes('--check')) checkNames(out);
  else refresh(out);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
