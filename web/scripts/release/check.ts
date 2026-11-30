// npm run release:check
// A package whose src changed since its last tag must list a change in a fragment or under Unreleased, and its changelog's
// newest version must not be newer than package.json's. The site only warns. Exits 1 on a failure.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { extractSection, hasNoChanges, latestVersion } from '../../../scripts/release/changelog.mjs';
import type { DepsFile, Lockfile } from '../../src/credits/lockDeps';
import { TARGETS, commitsSince, lastTag, repoRoot } from './git';
import { pendingNotes, readFragments, unknownTargetFolders } from './fragments';

const root = repoRoot();
const app = JSON.parse(readFileSync(join(root, 'web/package.json'), 'utf8')) as { dependencies: Record<string, string> };
const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8')) as Lockfile;
const credits = JSON.parse(readFileSync(join(root, 'web/src/credits/deps.json'), 'utf8')) as DepsFile;
const unknownFolders = unknownTargetFolders(root);
for (const folder of unknownFolders) console.log(`FAIL fragments: unknown target folder ${folder}`);
let failed = unknownFolders.length > 0;
for (const t of Object.values(TARGETS)) {
  const file = join(root, t.changelog);
  const problems: string[] = [];
  if (!existsSync(file)) {
    console.log(`FAIL ${t.name}: ${t.changelog} is missing.`);
    failed ||= !!t.manifest;
    continue;
  }
  const text = readFileSync(file, 'utf8');
  let fragments: ReturnType<typeof readFragments>;
  try {
    fragments = readFragments(root, t.name);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    for (const line of message.split('\n')) console.log(`FAIL ${t.name}: ${line}`);
    failed = true;
    continue;
  }
  const pending = pendingNotes(text, fragments);
  const tag = lastTag(root, t);
  const src = commitsSince(root, t, tag).filter((c) => c.files.some((f) => t.path === '' || f.startsWith(`${t.path}/src/`)));
  // A version cut but not yet tagged covers the commits since the last tag (the window between release:cut and the tag).
  const latestCut = latestVersion(text);
  const cutUntagged = !!latestCut && tag !== `${t.prefix}-v${latestCut}` && !hasNoChanges(extractSection(text, latestCut));
  if (src.length && !cutUntagged && hasNoChanges(pending))
    problems.push(`${src.length} commits since ${tag || 'the start'}, but Unreleased and fragments list nothing`);
  if (t.manifest) {
    const { name, version } = JSON.parse(readFileSync(join(root, t.manifest), 'utf8')) as { name: string; version: string };
    const recorded = {
      'web/package.json': app.dependencies[name],
      'package-lock.json (web)': lock.packages.web?.dependencies?.[name],
      [`package-lock.json (${t.path})`]: lock.packages[t.path]?.version,
      'web/src/credits/deps.json': credits.deps.find((dep) => dep.direct && dep.name === name)?.version,
    };
    for (const [file, actual] of Object.entries(recorded)) {
      if (actual !== version) problems.push(`${file} lists ${actual ?? 'no version'}, expected ${version}`);
    }
    const latest = latestCut;
    const taggedVersion = tag.slice(t.prefix.length + 2);
    const cmp = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });
    if (!latest) {
      if (tag) problems.push(`${tag} exists but the changelog has no released version`);
    } else {
      if (cmp(latest, version) > 0) problems.push(`the changelog's ${latest} is newer than package.json's ${version}`);
      if (tag && cmp(latest, taggedVersion) < 0) problems.push(`${taggedVersion} is tagged but the changelog stops at ${latest}`);
    }
  }
  const label = t.manifest ? 'FAIL' : 'WARN';
  if (!problems.length) console.log(`ok   ${t.name}`);
  for (const p of problems) console.log(`${label} ${t.name}: ${p}`);
  if (problems.length && t.manifest) failed = true;
}
process.exit(failed ? 1 : 0);
