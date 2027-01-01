# Contributing

This is a one-maintainer project, and much of its code is written with AI assistance.
[AGENTS.md](AGENTS.md) is the full contract for people and agents alike; this page is the short
version. Questions and ideas are welcome as GitHub issues.

## Setup

```sh
npm ci            # from the repository root; links the workspaces and builds the games (10 to 20 minutes)
npm run dev       # http://localhost:5173
```

Run commands from the repository root unless a page says otherwise. Most `npm run` commands on
this page also work from `web/`; `npm ci` and `npm run build:packages` are root-only.

## Branches

`master` holds releases and `develop` collects finished work. Nobody commits on either, and
several agents work at once, so every task gets its own branch. In a worktree:
`git fetch origin && git switch -c feature/<short-name> origin/develop`. Before the first commit,
check that `git merge-base --is-ancestor origin/develop HEAD` succeeds. Commit small and often
(one feature or one game per commit, about 3 uncommitted files at most, `git commit -- <paths>`
so you only commit your own files) and push the branch every 5 to 10 minutes when it has new
commits. No workflow runs on a feature branch push.

To finish, run `git fetch origin && git merge origin/develop` on the feature branch and settle
any conflicts there. Once the checks pass, run
`git switch --detach origin/develop && git merge --no-ff feature/<short-name> && git push origin HEAD:develop`.
If another push advances `develop` first, switch back to the feature branch and repeat the finish
steps. After a successful push, delete the finished feature branch locally and on origin unless
work on it continues. Never push `master`, never force-push, never rewrite pushed
history, and never use `git stash` (every worktree shares one stash list). Keep each worktree
independent: run `npm ci` in it and never link its `node_modules` or `games/*/disk` to another
checkout. A pull request into `master` is opened only when the maintainer says it is time, and
only against `lewismoten/GameMaker-SandboxEdition` (`--repo lewismoten/GameMaker-SandboxEdition
--base master --head develop`), not the upstream repository.

## Before you push

From the repository root (or `web/`):

```sh
npm run format
npm run lint
npm run typecheck
npm run heavy -- npx vitest run
```

`npm run typecheck` checks SDK declarations, runs TypeScript on `web/` with a 4 GB heap, then
typechecks the tools package.
If lint or typecheck reports stale declarations, run `npm run build:packages` from the root.
Use `npm run verify:changed` before merging. It compares against `origin/develop` by default
(`-- --base <ref>` selects another base), runs Prettier and ESLint on applicable changed files,
typechecks the whole project, and runs related tests, including tests that read changed data or
docs. It fails when a whole-file entry in `web/test/slowTests.json` no longer matches its test
count. It also runs `release:check` when package source or a release fragment changed and prints
the separate check command for each changed game (and `npm run check:steady`, from `web/`, for
Level check changes).

From the repository root, `npm run verify` checks formatting, runs lint, typechecks the project,
runs tests, verifies packages, and checks release notes. Run these checks locally. GitHub
Actions handles builds and publishing.
When several checkouts share one machine, run builds, full test runs, performance checks,
walkthrough recordings, and game checks through `npm run heavy -- <command...>`, which shares a
few slots among them; on your own machine with one checkout, the plain commands are fine. If you
changed a game, rebuild it and run `npm run check:games -- --game <id>`. The full game check compares two
independent builds byte for byte. Add `--quick` to skip that comparison during development, or
`--play` for the Level check bot's play findings.
Leave generated `disk/` folders out of commits. Bump the game's `"version"` in `about.json`
once if its built content changed since the last push to `master`.

## Release notes

For a change users or package consumers see, add a Markdown file under
`changes/unreleased/<target>/`. Choose `pages` for the site or `engine`, `archives`, or
`tools` for the package. Name the file for the branch or a short slug. Use one heading
(`### Added`, `### Changed`, `### Fixed`, `### Removed`, or `### Security`), a blank line,
and one single-line `- ` bullet in plain US English. Leave the shared changelog to
`release:cut`, which collects the fragments.

Edits confined to repository contributor READMEs or the root README need no fragment, even
when accompanied by a root `NOTICE.md` credit for those edits. The usual user-facing rule
applies to public guides in `docs/` and to package READMEs and notices. A credit change that
package consumers receive needs a fragment. See the [release guide](docs/package-releases.md).

## Credits

Credit third-party code, data, source material, and AI contributions as soon as you use them.
For third-party code or data, give the author and license in [NOTICE.md](NOTICE.md) and add a
short note in the file that uses it. For AI contributions, record the tool, exact model and
version, and what each made. Credit a new tool or model in the root notice and in the affected
game's credits. On commits a model helped write, merges and release commits included, add a
`Co-authored-by` trailer for each contributing model. A model family name suffices there.
Edit one notice entry at a time and check for duplicate paragraphs after merging.

The content rules for anything that ships (secret games, privacy, US English, one
voice) are in AGENTS.md and [docs/agents/content-rules.md](docs/agents/content-rules.md). Do not edit `code/`, `cd/` or `runtime/`: they are the original release.
