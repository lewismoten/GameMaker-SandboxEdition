# In-play speed picker keyboard access

**Q221.** Commit `2ffe9afa8` already wired Shift+F6 into the player. The canvas and toolbar intercept the shortcut before it reaches the engine's window listener. Plain Tab still sends DOS scan code 15. The scene's binding check serves arrow chords, so the existing shortcut works independently of the character's bindings. The Chromium walk verified this with a character that walks right on Tab. See `web/src/player/speedPick.ts:40`, `web/src/player/player.ts:186`, and `web/packages/engine/src/engine/scene.ts:489`.

**Q222.** Replaced the hand-built controls and fake Keys action with a running level mounted by the real player. The previous fixture had already attached a keyboard, but it predicted that Shift+Tab from the picker reached the canvas. The real player prepends the on-screen keys toggle. The historical third argument was the canvas passed to the two-argument `speedPick(corner, speed)` function. JavaScript ignored it, and `2ffe9afa8` had already removed it. See `web/src/player/screenKeys.ts:182` and `web/src/player/speedPick.browser.test.ts:7`.

The test follows the keyboard from the canvas to the picker while a game key is held. It checks that entering the toolbar releases held game keys, arrow presses change the running speed, Tab reaches Keys, Space opens its dialog, and Escape returns to the canvas. In the reverse direction, Shift+Tab reaches the on-screen keys toggle, Enter opens it, and Shift+F6 returns to gameplay. The test checks that DOS receives Tab again after the return.

## Verification

Sunday, November 29, 2026. Times are UTC.

| Time        | Check                                                                                                                                                                           | Result                                                                                                                                                                                      |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 16:59       | `git log --oneline -10`, followed by the picker file history                                                                                                                    | Worktree HEAD was `d48ec3e4f`. The file history identified the existing Q221 fix.                                                                                                           |
| 16:59–17:00 | Root `npm ci`                                                                                                                                                                   | Passed. Game build outputs were ready. npm reported zero vulnerabilities.                                                                                                                   |
| 17:01–17:02 | `npx vitest run src/player/speedPick.browser.test.ts` from `web/`                                                                                                               | The first fixture failed to initialize its bundle URL. The second found two buttons matching “Keys.” After supplying a page URL and matching the exact button name, the focused run passed. |
| 17:01–17:03 | `npx tsc --noEmit -p .` from `web/`                                                                                                                                             | The first run exhausted Node's default heap. The same command passed with `NODE_OPTIONS=--max-old-space-size=6144`.                                                                         |
| 17:03       | Chromium regression check with a temporary copy of `player.ts` from `2ffe9afa8^`                                                                                                | The character moved on Tab, then the picker focus assertion failed immediately after Shift+F6, reproducing Q221. The temporary files were removed.                                          |
| 17:03       | `npx vitest run src/player/ src/walkthrough/player.test.ts test/arrowChords.test.ts test/carlKeyboard.test.ts test/loafKeyboard.test.ts test/logicKeyboard.test.ts` from `web/` | All 70 tests in 15 files passed, including the completed Chromium walk.                                                                                                                     |
| 17:01–17:03 | `npx prettier --check src/player/speedPick.browser.test.ts` and `npx eslint src/player/speedPick.browser.test.ts` from `web/`                                                   | Both passed on the final test file.                                                                                                                                                         |

The changes are uncommitted. The existing player keyboard regression credit in `NOTICE.md:422` covers this work. Chromium closed after each run.

## Suggested commit message

```text
Test in-play speed picker navigation on the mounted player

Q221: Verify Shift+F6 enters and leaves the toolbar while DOS Tab moves the character.
Q222: Exercise the actual toolbar order, speed selection, and Keys dialog with the engine keyboard attached.
```
