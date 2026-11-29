// Guard: an agent's run report (REPORT.md) must never be tracked at the repository root.
// AGENTS.md keeps agent notes out of the repo; /REPORT.md is gitignored, but a merge or
// `git add -f` can still track one. verify:changed runs this test whenever REPORT.md
// changes (case-insensitive), via an explicit selector; the full npm run verify always runs it.
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '../..');

describe('repository root', () => {
  it('tracks no REPORT.md (agent run notes go in a scratchpad)', () => {
    // --cached lists the index, so a staged REPORT.md fails before it is committed too.
    const top = execFileSync('git', ['ls-files', '--cached'], { cwd: root, encoding: 'utf8' })
      .split('\n')
      .filter((f) => f && !f.includes('/'));
    expect(top.filter((f) => /^report\.md$/i.test(f))).toEqual([]);
  });
});
