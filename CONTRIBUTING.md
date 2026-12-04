# Contributing

This is a one-maintainer project, and much of its code is written with AI assistance.
[AGENTS.md](AGENTS.md) is the full contract for people and agents alike; this page is the short
version. Questions and ideas are welcome as GitHub issues.

## Setup

```sh
npm ci            # from the repository root; links the workspaces and builds the games
cd web && npm run dev
```

## Branches

`master` holds releases and `develop` collects finished work. Nobody commits on either, and
several agents work at once, so every task gets its own branch. In a worktree:
`git fetch origin && git switch -c feature/<short-name> origin/develop`. Commit small and often
(one feature or one game per commit, about 3 uncommitted files at most, `git commit -- <paths>`
so you only commit your own files) and push the branch every 5 to 10 minutes when it has new commits; no workflow runs on a
branch push. To finish, merge `origin/develop` into the feature branch, settle conflicts there,
and once the checks pass, run
`git switch --detach origin/develop && git merge --no-ff feature/<short-name> && git push origin HEAD:develop`.
If `develop` moved first, repeat. Never push `master`, never force-push, never rewrite pushed
history, and never use `git stash` (every worktree shares one stash list). Keep each worktree
independent: run `npm ci` in it and never link its `node_modules` or `games/*/disk` to another
checkout. A pull request into `master` is opened only when the maintainer says it is time, and
only against `lewismoten/GameMaker-SandboxEdition` (`--repo lewismoten/GameMaker-SandboxEdition
--base master --head develop`), not the upstream repository.

## Before you push

From `web/`:

```sh
npm run format
npm run lint
npx tsc --noEmit -p .
npx vitest run
```

`npm run verify:changed` runs Prettier and ESLint on changed files, typechecks the whole project,
runs related tests, and adds `release:check` when package source or a release fragment changed.
After changing a package's exports, run `npm run build:packages` from the root before the
typecheck. Heavy jobs (full test run, builds, `check:games`) go through `npm run heavy -- <command>`.
From the repository root, `npm run verify` checks formatting, runs lint, typechecks the project,
runs tests, verifies packages, and checks release notes. If you changed a game, rebuild it and run
`npm run check:games -- --game <id>` (`--quick` skips the rebuild); it also checks that two independent builds match byte for
byte. CI only builds and publishes, so every check runs locally. Generated `disk/` folders are never
committed. Bump the game's `"version"` in `about.json`
once if its built content changed since the last push to `master`.

## Release notes

For a change users or package consumers see, add a Markdown file under
`changes/unreleased/<target>/`. Choose `pages` for the site or `engine`, `archives`, or
`tools` for the package. Name the file for the branch or a short slug and write one category heading, a blank
line, and one single-line bullet in plain US English. Do not edit the shared changelog; the release
command collects the fragments. Edits that only touch repository READMEs need no fragment. See the [release guide](docs/package-releases.md).

## Credits

Credit anything that is not this project's own, as soon as you use it: third-party code or
data (with its license, in [NOTICE.md](NOTICE.md)), every AI tool or model that made anything,
and source material. Name the exact model, and add a `Co-authored-by` trailer to commits it
helped write. The content rules for anything that ships (secret games, privacy, US English, one
voice) are in AGENTS.md and [docs/agents/content-rules.md](docs/agents/content-rules.md). Do not edit `code/`, `cd/` or `runtime/`: they are the original release.
