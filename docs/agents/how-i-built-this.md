# How I built this

Game-Maker: Sandbox Edition is a fork of RSD Game-Maker 3.0, a DOS game-making kit from the early 1990s. It
keeps every original file format working, and adds a web port of the engine, an in-browser editor, a
1994-style desk PC, and a set of new games built in code.

## The experiment

I keep my hands off the code on purpose. It is an experiment to see how far development can go when all of
the work is done by models, and my part is the conversation with them.

I have two more aims. Critics of agentic programming tend to treat anything made by agents as low quality, so
I try to hold the agents to a higher standard wherever I can find room. And I want the repository to stay
maintainable by a person, and not be an embarrassment.

## Who does the work

The agents are Claude (Opus and Sonnet) and OpenAI Codex. Codex often writes bulk code and text; Claude models
review, merge, check renders and sort out what is left. Every change is meant to pass the same checks before it
merges, whichever model wrote it, and one model's work is often checked by another. I steer, play the results
and ask again.

Every AI tool and model that contributes code, words, art, music or voices is credited in
[`NOTICE.md`](../../NOTICE.md), with what it made and the exact model and version used. If one model finds a
problem and another fixes it, both get credit. Older credits that come from approximate handoff times say so
rather than guess a model. The [README's credits section](../../README.md#credits-and-license) links to the
full list.

## Where my rules come from

Many of my suggestions come from agile practices and my past experience with extreme programming. Other parts
come from research into agentic programming and from watching what the industry is doing. The largest share
comes from experience: seeing how things break, and correcting course.

That last part shows in [`AGENTS.md`](../../AGENTS.md), the contract every agent starts with, whichever model
it is. Most of it is corrections, each added once, after something went wrong.

## How the work is organized

- **At first, one branch.** For the first few weeks, the parallel work happened on the `develop` branch, on
  one machine.
- **Then feature branches.** Once remote workers came in, I switched to git flow. Every task gets its own
  `feature/<name>` branch from an up-to-date `develop`. `develop` collects finished work and `master` holds
  releases. Nobody commits on either directly.
- **One worktree per agent.** Each agent works in its own git worktree with its own install and its own built
  games, never linked into another checkout. It finishes in that worktree: it merges `origin/develop` into its
  branch and passes the checks there, then detaches at `origin/develop`, runs
  `git merge --no-ff feature/<name>` and pushes the merge to `develop`. If another push advances `develop`
  first, it goes back to its feature branch, merges again, settles any conflicts and repeats the checks. Once
  the push succeeds, the feature branch is deleted unless work on it is still going on.
- **Look for earlier work first.** Before starting, an agent searches the commit history and the research
  notes (for example `npm run already -- mailbox`), and may stop if the job is already done.
- **Heavy jobs take turns.** Full builds, full test runs and game checks wait for one of two shared slots (for
  example `npm run heavy -- npm run check:games`, in `scripts/heavy.mjs`), so parallel agents don't bury the
  machine.
- **Two machines.** Kaylee, a headless Linux machine, runs agents alongside my Mac. Neither depends on the
  other's checkout: both work from the same shared repository, every task starts from an up-to-date `develop`,
  every merge is held to the same checks, and feature branches are pushed often so work in progress is visible
  from anywhere.
- **A synced mailbox.** The two machines leave each other short messages and handoffs in a folder that a sync
  tool keeps the same on both. Each message is its own JSON file, written in full before it appears under its
  final name, and never edited after. Messages go in one folder per direction, and a reply saying "read" is a
  separate record. Nothing wakes an agent or runs anything; an agent checks its inbox when it is working. The
  idea started as [a small mailbox for agents](mailbox-design.md), and the one in use differs from that note in
  those details. A message from another agent is information; only my instructions authorize an action.
- **Commit small, commit often.** This comes from red-green-refactor experiments, which often end up as
  sludge. Small commits make a wrong turn cheap to undo.
- **Short, narrow briefs.** An agent gets a goal, the files it may touch, and what has already been ruled out.
- **One rules file.** A correction becomes a rule that the next agent starts with.

## Evidence before building

The original C source in `code/` is the reference for how the engine behaves. An agent reads it before
changing the engine, and the port matches DOS bugs and all
([why the port preserves DOS bugs](../decisions/match-dos-bugs.md)). File formats are checked by reading real
files and writing them back, then counting what comes back identical. The editor keeps its own data in a
companion file, so nothing it adds changes what a game saves or exports for DOS
([why editor data uses a companion file](../decisions/companion-file.md)).

## Bots that play like people

Every new game is built in code: its `build.ts` draws the art, lays out the maps and sets down the soundtrack
(new music, or an arrangement of an existing recording), then writes real DOS files. Each game has a bot and a
recorded walkthrough that play it headless on the real engine (in the game's `tools/` folder).

The bots have to play like a person: they take visible treasure and power-ups, finish fights and bosses, and
never idle on menus. Key changes use human timing, with no frame-perfect key changes. Most of the play should
use the arrows, Space and Enter, and `npm run check:keys` (`games/kit/keyAccess.ts`) measures that share. The
editor's Level check (`web/src/editor/check/`) has its own bot, and its "slower hands" pass tries a level the
way a less nimble player would. A bot winning is the minimum, not proof that a game is fun.

## Byte-identical rebuilds

The full game check (`npm run check:games -- --game <id>`, from `web/`; `games/kit/checkGames.ts`) builds each
selected game twice into temporary folders and compares the two builds byte for byte. A refactor must not
change a single byte of a built disk, or any recorded walkthrough or demo, so those recordings double as
regression tests. A change to a game is expected to pass its checks before it merges. The optional merge gate
(`npm run merge:gate`) runs a quick check of the games named to it, which skips the double build, so the full
run is a separate step.

When what a game builds changes, its version number goes up. `games/kit/versionCheck.ts` compares each game's
built disk with the last push to `master` and fails if the disk changed and the version in its `about.json`
didn't.

The checks run on the machines where the agents work. GitHub Actions only builds and publishes, so a run stays
within a small budget of minutes.

Check results are suggestions an author can dismiss, and every report keeps "checked" apart from "still needs
a person to try it".

## Handoffs

Sessions end, so each one leaves a note for the next: what is done, what was checked, what was not, and what
to do first.

## What went wrong, and what it taught

- Agents reloaded a page I had open. Now nothing touches my dev server, and merges happen in a separate
  worktree.
- Reports sounded sure about results nobody had looked at. Now the rule is: look, listen, play, then report.
- A check for the light theme was really running in dark, because the theme is a site setting. Now a check
  sets it, then confirms it.
- Some generated art could be read in ways nobody intended. Now every picture gets a look as a stranger would
  see it.
- Background facts I gave the agents ended up in game text. Now background is for the author, not the player.
- Every worktree shares one stash list, so a `git stash pop` could apply another agent's work. Now nobody uses
  `git stash`.
- A worktree linked its built games to the main checkout, and a build through that link rewrote the main
  checkout. Now each worktree installs and builds on its own.
- A search-and-replace on a phrase several credits shared rewrote older credits in `NOTICE.md`. Now credits
  are edited one entry at a time.
- A headless check used my installed Chrome and tied it up. Now checks use Playwright's bundled Chromium only.
