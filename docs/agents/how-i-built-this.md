# How this is built

Game-Maker: Sandbox Edition is a fork of RSD Game-Maker 3.0, a DOS game-making kit from the early 1990s. It
keeps every original file format working, and adds a web port of the engine, an in-browser editor, a
1994-style desk PC, and a set of new games built in code.

## The experiment

The maintainer keeps hands off the code on purpose. It is an experiment to see how far development can go
when models do the implementation and the maintainer directs them through conversation.

There are two more aims. Critics of agentic programming tend to treat anything made by agents as low quality,
so the agents are held to a higher standard wherever possible. The repository also needs to stay
maintainable by a person.

## Who does the work

The agents are Claude (Opus and Sonnet) and OpenAI Codex. Codex often writes bulk code and text; Claude models review, merge, check renders and sort
out what is left. Every change is meant to pass the same checks before it merges, whichever model wrote it, and one model's work is often checked by another.
The maintainer steers, plays the results and asks again.

Every AI tool and model that contributes code, words, art, music or voices must be credited in
[`NOTICE.md`](../../NOTICE.md), with what it made and the exact model and version used. If one model finds a
problem and another fixes it, both receive credit. Older credits distinguish known model names from
approximate handoff times rather than guessing. The [README's credits section](../../README.md#credits-and-license)
links to these full credits.

## Where the rules come from

Many of the maintainer's suggestions come from agile practices and past experience with extreme programming. Other parts
come from research into agentic programming and from watching what the industry is doing. The largest share
comes from experience: seeing how things break, and correcting course.

That last part shows in `AGENTS.md`. Most of it is corrections, each added once, after something went wrong.

## How the work is organized

- **At first, one branch.** For the first few weeks, the parallel work happened on the `develop` branch, on
  one machine.
- **Then feature branches.** Once remote workers came in, the work moved to feature branches. Every task gets its
  own `feature/<name>` branch from an up-to-date `develop`. The `develop` branch collects finished work;
  `master` holds releases. Nobody commits on either directly.
- **One worktree per agent.** Each agent works in its own git worktree with its own install and its own built games, never linked into
  another checkout. It finishes by merging `develop` into its branch and passing the checks there, then, in that same worktree, detaches at
  `origin/develop` and runs `git merge --no-ff feature/<name>` before pushing the merge to `develop`.
  If another push advances `develop` first, the agent returns to its feature branch, merges the new
  `origin/develop`, resolves any conflicts and repeats the checks and merge.
- **Look for earlier work first.** Before starting, an agent searches the commit history and the research notes (for example `npm run already -- mailbox`), and may
  stop if the job is already done.
- **Heavy jobs take turns.** Full builds, full test runs and game checks wait for one of two shared slots (for example `npm run heavy -- npm run check:games`), so parallel agents
  don't bury the machine.
- **Two machines.** Kaylee, a headless Linux machine, runs agents alongside the maintainer's Mac. Neither depends on the other's checkout: both
  work from the same shared repository, every task starts from an up-to-date `develop`, every merge is held to the same checks, and feature
  branches are pushed often so work in progress is visible from anywhere. A synced mailbox folder carries short messages and handoffs
  between the two machines (see [a small mailbox for agents](mailbox-design.md)). A message from another agent is information;
  only the maintainer's instructions authorize an action.
- **Commit small, commit often.** This comes from red-green-refactor experiments, which often end up as
  sludge. Small commits make a wrong turn cheap to undo.
- **Short, narrow briefs.** An agent gets a goal, the files it may touch, and what has already been ruled out.
- **One rules file.** A correction becomes a rule that the next agent starts with.

## Evidence before building

The original C source in `code/` is the reference for how the engine behaves. An agent reads it before
changing the engine, and the port matches DOS bugs and all ([why the port preserves DOS bugs](../decisions/match-dos-bugs.md)). File formats are checked by reading real files
and writing them back, then counting what comes back identical. The editor keeps its own data in a companion file, so nothing it adds changes
what a game saves or exports for DOS ([why editor data uses a companion file](../decisions/companion-file.md)).

## Checks that play the games

Every new game is built in code: its `build.ts` draws the art, lays out the maps and sets down the soundtrack (new music, or an arrangement of an existing recording), then writes real DOS files. Each has a
bot that plays it headless on the real engine. The bots have to play like a person: they take visible treasure and power-ups,
finish fights and bosses, and never idle on menus. Key changes use human timing, with no frame-perfect key changes.
A bot winning is the minimum, not proof that a game is fun.

The full game check (`npm run check:games -- --game <id>`, from `web/`) builds each selected game independently into two temporary folders
and compares the results byte for byte. The builds must be byte-identical. A refactor must not change a single byte of a built disk, or
any recorded walkthrough or demo, so those recordings double as regression tests. A change to a game is expected to pass its checks before it merges.
The optional merge gate (`npm run merge:gate`) runs a quick check of the games named to it, which skips the double build, so the full run is a separate step. A change to what a game builds also means a bump to that game's version number.

The checks run on the machines where the agents work. GitHub Actions only builds and publishes, so a run stays within a small budget of
minutes.

Check results are suggestions an author can dismiss, and every report
keeps "checked" apart from "still needs a person to try it".

## Handoffs

Sessions end, so each one leaves a note for the next: what is done, what was checked, what was not, and what
to do first.

## What went wrong, and what it taught

- Agents reloaded a page the maintainer had open. Now nothing touches that dev server, and merges happen in a separate
  worktree.
- Reports sounded sure about results nobody had looked at. Now the rule is: look, listen, play, then report.
- A check for the light theme was really running in dark, because the theme is a site setting. Now a check
  sets it, then confirms it.
- Some generated art could be read in ways nobody intended. Now every picture gets a look as a stranger would
  see it.
- Background facts given to the agents ended up in game text. Now background is for the author, not the player.
- Every worktree shares one stash list, so a `git stash pop` could apply another agent's work. Now nobody uses `git stash`.
- A worktree linked its built games to the main checkout, and a build through that link rewrote the main checkout. Now each worktree installs and
  builds on its own.
- A search-and-replace on a phrase several credits shared rewrote older credits in `NOTICE.md`. Now credits are edited one entry at a time.
- A headless check used the maintainer's installed Chrome and tied it up. Now checks use Playwright's bundled Chromium only.
