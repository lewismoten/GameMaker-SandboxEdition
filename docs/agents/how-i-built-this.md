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

The agents are Claude (Opus and Sonnet) and OpenAI Codex. Codex often writes bulk code and text; Claude models review, merge, check renders and sort
out what is left. Every change is meant to pass the same checks before it merges, whichever model wrote it, and one model's work is often checked by another.
I steer, play the results and ask again. Every model that made something is named in [`NOTICE.md`](../../NOTICE.md), change by change, with
the exact model where it is known, and the README links it.

## Where my rules come from

Many of my suggestions come from agile practices and my past experience with extreme programming. Other parts
come from research into agentic programming and from watching what the industry is doing. The largest share
comes from experience: seeing how things break, and correcting course.

That last part shows in `AGENTS.md`. Most of it is corrections, each added once, after something went wrong.

## How the work is organized

- **At first, one branch.** For the first few weeks, the parallel work happened on the `develop` branch, on
  one machine.
- **Then feature branches.** Once remote workers came in, I switched to feature branches. Every task gets its
  own `feature/` branch from `develop`, and nobody commits on `develop` or `master` directly.
- **One worktree per agent.** Each agent works in its own git worktree with its own install and its own built games, never linked into
  another checkout. It finishes by merging `develop` into its branch and passing the checks there, then, in that same worktree, detaches at
  `origin/develop` and merges its branch in.
- **Look for earlier work first.** Before starting, an agent searches the commit history and the research notes (for example `npm run already -- mailbox`), and may
  stop if the job is already done.
- **Heavy jobs take turns.** Full builds, full test runs and game checks wait for one of two shared slots (for example `npm run heavy -- npm run check:games`), so parallel agents
  don't bury the machine.
- **Two machines.** A second computer, a headless Linux machine, runs agents alongside my Mac, the first machine. Neither depends on the other's checkout: both
  work from the same shared repository, every task starts from an up-to-date `develop`, every merge is held to the same checks, and feature
  branches are pushed often so work in progress is visible from anywhere. The two leave each other messages in a plain shared folder (see
  [a small mailbox for agents](mailbox-design.md)).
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
bot that plays it headless on the real engine. The bots have to play like a person: they take the treasure they can see, finish the fights,
don't idle on menus, and don't change keys faster than a hand could. A bot winning is the minimum, not proof that a game is fun.

The full game check builds each selected game twice and compares the two builds byte for byte. A refactor must not change a single byte of a built disk, or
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

- Agents reloaded a page I had open. Now nothing touches my dev server, and merges happen in a separate
  worktree.
- Reports sounded sure about results nobody had looked at. Now the rule is: look, listen, play, then report.
- A check for the light theme was really running in dark, because the theme is a site setting. Now a check
  sets it, then confirms it.
- Some generated art could be read in ways nobody intended. Now every picture gets a look as a stranger would
  see it.
- Background facts I gave the agents ended up in game text. Now background is for the author, not the player.
- Every worktree shares one stash list, so a `git stash pop` could apply another agent's work. Now nobody uses `git stash`.
- A worktree linked its built games to the main checkout, and a build through that link rewrote the main checkout. Now each worktree installs and
  builds on its own.
- A search-and-replace on a phrase several credits shared rewrote older credits in `NOTICE.md`. Now credits are edited one entry at a time.
- A headless check used my installed Chrome and tied it up. Now checks use Playwright's bundled Chromium only.
