Times in this file: America/New_York local (EST, UTC-05:00) unless marked UTC.

# Held-rise rollout to the remaining Starters (Sunday 2026-11-29)

## What was already done

Batches A–I (2026-11-15) and the 2026-11-24 on-foot batch already put `{ heldRise: { push: 12 } }` +
`bot.jumpHold = 8` in almost every Starter (`git log origin/develop`, e.g. 5fdfa7d49 "batch I, the last").
This run audited what was left.

## Adopted (5 games, uncommitted on disk)

The kit's default hero (`buildHero(heroBlocks)`) with only a throw sequence added. Earlier batches
called them "custom hero" and skipped them, but their jump is the stock kit jump.

| Game | id | Version | Walkthrough |
|---|---|---|---|
| Drop Down | drop-down | 1.3 → 1.4 | re-recorded (2:36) |
| Fireworks Night | fireworks | 1.3 → 1.4 | re-recorded (3:50) |
| The Giant | giant | 1.3 → 1.4 | re-recorded (2:58) |
| Throw It | throw-it | 1.2 → 1.3 | unchanged (still replays) |
| Who Wins? | who-wins | 1.3 → 1.4 | re-recorded (2:30) |

Per game: `src/hero.ts` `buildHero(heroBlocks, { heldRise: { push: 12 } })`; `tools/play.ts`
`bot.jumpHold = 8`; `controls.json` Space text "Hold Space to rise; release to steer with Left and
Right. Land before jumping again." (the batch H wording); `about.json` minor bump; one credits line
in `src/text.ts` ("Held-rise jump and bot timing by Claude Opus 5.5, directed by Lewis Moten.");
`web/src/manual/printables/levelViews/<id>.json` regenerated (crop one row lower: the held jump peaks
lower). Also: a NOTICE.md entry ("Starter held-rise jumps, throwing heroes") and the fragment
`changes/unreleased/pages/held-rise-throwing-starters.md`.

Why walkthroughs were re-recorded: The Giant's old recording didn't reach the ending on the new jump
(37 keys unplayed). After the credits line was added, Drop Down, Fireworks and Who Wins? ran exactly
481 frames longer than recorded (the credits screen holds longer), so they were re-recorded too. Every
new recording reaches the ending with 0 keys unplayed.

## Skipped, with reasons

- **Snow Trails (snow): tried and reverted.** Batch H filed it as "custom overhead hero", which is
  only true for level 3; levels 1–2 use the plain default hero. Under held-rise the bot failed its
  own lesson check, `route.ts:27` "jumping should leave fresh powder at column 17". Measured: the
  rise peaks about 66 px up (y 180 → 114) whatever the hold (8–20 ticks tried, starting at columns
  14 and 15); after release the hero falls back in about 6 ticks at 4 px/tick sideways (about 24 px),
  and holding Right with Space stops the rise altogether. No held-rise input skips even one 20 px
  powder column, so the "Jumping can leave gaps" lesson needs a level or lesson change (beyond this
  brief). All three files restored from HEAD, disk rebuilt, original `check.ts` passes.
- **Excluded by the brief:** jump-boots, kit-moves, momentum, power-up.
- **Left out by earlier batches, reasons on record, not reopened:** colors (spike lesson needs mid-air
  jumps), flash-safe (same), meet-the-monsters (grounded-hop trials fail its no-extra-hurt lesson),
  one-more-try / Try Again (running jump falls into the 4-block pit), watch-your-step and
  your-first-game (safe spike crossings need the old jump), graduation-moving (reverse ice crossing
  fails), swim and teach-test-twist (stone spacing and gaps go past one held jump's reach).
- **Custom jumps or heroes (not the default hero):** choose-hero (jump height is the lesson),
  home-keys (Q/E leaps), duck, inventory, many-weapons, walk-the-ground (own hero blocks and moves),
  around-the-room (its own turned hero: Space pushes away from whichever wall is the floor, and
  held-rise only rises straight up).
- **No jump (top-down heroes):** corner-view, diagonal-wrap, overhead, road-tiles, shore, town-links.

## Checks (exact results)

- `heldRiseProof.ts --sweep`: exit 0. push 8–44 bounded (12: peak 52, lift 0); 45 and 48 REJUMP, as
  expected.
- `midairJump.ts` on the five: all `hero.chr Space 12 … bounded`; "0 hero sequences can jump again in
  the air".
- `tools/check.ts`, each of the five: exit 0. Probed directly: deaths 0, ended won, hit points 50/50.
  Scores the same as the old jump (baseline run on HEAD sources): drop-down 120, fireworks 0, giant
  370, throw-it 270, who-wins 220; play length the same (giant 627 → 624 ticks).
- `checkGames.ts --game <the five> --quick` (final run): every game ok on bounds, check, walk, text,
  hidden, level, controls, leap, pal, intent (where present); versions ok. Its "levelSecrets and box
  hours: FAIL" then was only because 130 games' disks weren't built in this worktree
  (`syncCheck.ts:25`). After `npm run build:games`, `syncCheck.ts` says "current".
  Advisory: monsters hidden at the screen edge in fireworks scene 3 (was there before: the first run
  also listed giant 2).
- `levelCheck.ts <id>`: drop-down "2 errors and warnings, 0 new"; fireworks, giant, throw-it, who-wins
  "0 errors and warnings, 0 new"; all exit 0.
- `versionCheck.ts drop-down fireworks giant throw-it who-wins snow`: "versions: ok (against
  b94401e2b, the last push to master)". (Whole-repo run: see the last line below.)
- Prettier from the root on every changed file: "All matched files use Prettier code style!"
  (From `web/`, the generated levelViews JSON gets flagged because the root .prettierignore isn't
  applied there; the HEAD copies format the same way.)
- ESLint: `web/eslint.config.js` covers `web/` only, so the changed `games/**/*.ts` files are
  "outside of base path" (0 errors, 15 warnings of that kind). No lint-covered TypeScript changed.
- `tsc --noEmit -p .` (web, `--max-old-space-size=12288`, the default heap ran out): exit 0.
- vitest, 12 files (starterHeroes, levelViews, levelSecrets, playtime, levelRooms, notices,
  levelStates, signCredits, historyCredits, midairRule, release fragments, bardCredits), after
  building all games: 12 passed, 177 passed. (Before building all disks, 18 failed with ENOENT on
  unbuilt disks.)
- `midairJump.ts --strict` (every built game): exit 1, "38 hero sequences can jump again in the air
  (27 games)". None of the five is listed; the 27 are the skipped and excluded games above plus the
  Sandbox and Special games outside this brief (lark, maximus, mountain-next-door,
  noodle-observatory, pass-the-pie, thank-you-parade, very-far). Before this change the five would
  have been listed too (old default jump); I did not run the strict audit on HEAD.
- Whole-repo `versionCheck.ts` (no ids): stopped by my 590 s timeout (it rebuilds historical
  sources); only the scoped run above finished.
- Not done: full vitest, the reproducibility rebuild (`--quick` skips it), live keyboard play or
  listening. The new jump feel needs a person's play test, the way Lewis tried First Steps.

## Notes on the environment

- `npm ci --ignore-scripts`, then `npm run build:packages` (vite-node needs the packages' dist for
  vite.config), then `npm run heavy -- npm run build:games` so the disk-based tests could run. These
  wrote only ignored output.
- `scripts/levelSecrets.ts`, run while most disks weren't built, deleted 130 tracked levelSecrets
  files; each was restored from HEAD (`git show HEAD:<path>`). The five touched games' levelSecrets
  files came out unchanged.
- Scratch probes are in /tmp/heldrise-1129 (outside the repo). No servers were started; port 5173
  untouched.

## Timeline (Sunday 2026-11-29, EST)

- 12:24 PM: audit of earlier batches; npm ci.
- 12:26 PM: proof sweep passes; Snow built with held-rise; its bot fails the powder-gap lesson.
- 12:28 PM: Snow measured (no hold or start column clears a column) and reverted; its original check
  passes.
- 12:29 PM: the five throwing-hero Starters adopted; all five bot checks pass.
- 12:39 PM: check:games: Giant's walkthrough needs a re-record; re-recorded at 12:40 PM.
- 12:46 PM: credits lines added; three more walkthroughs re-recorded (credits timing).
- 12:48 PM: check:games: all per-game checks ok.
- 12:54 PM: tsc passes.
- 1:01 PM: all games built; 12 vitest files pass; sync check current.

## Suggested commit

```
Starters held-rise jump for the throwing heroes (Drop Down, Fireworks Night, The Giant, Throw It, Who Wins?)

Hold Space to rise, release to steer, one jump until landing ({ heldRise: { push: 12 } });
bots hold 8 ticks. Walkthroughs re-recorded for Drop Down, Fireworks Night, The Giant and
Who Wins? (Throw It still replays); Level Map views refreshed; minor version bumps; credits,
NOTICE and a pages fragment. Snow Trails left on the old jump: its powder-gap lesson needs
more sideways reach than one held jump gives.

- drop-down 1.4, fireworks 1.4, giant 1.4, throw-it 1.3, who-wins 1.4

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```
