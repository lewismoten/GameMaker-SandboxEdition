# DOS player touch targets (Q218 and Q219)

## Changes

Both CSS fixes were already present in commit `afe99bc8c`. The initial `git log --oneline -10` did not reach that commit. The panel's file history identified it. The queue file was absent from this worktree.

- **Q218.** The coarse-pointer rule includes plain buttons inside `.dp-presets` and all four `.dp-arrow` buttons. Each gets a 44 px minimum width and height. [Player panel CSS](web/src/editor/editors/integrator/dosPlayer/playerPanel.css#L471)
- **Q219.** The selector `dialog.modal[open] .dp select` has an extra class compared with the shared short-landscape selector. Its 44 px minimum height wins even when the shared stylesheet loads last. [Panel rule](web/src/editor/editors/integrator/dosPlayer/playerPanel.css#L477) · [Shared rule](web/src/editor/shell/dialogsPhone.css#L209)

I extended the existing 844 × 390 coarse-pointer browser test to check rendered width as well as rendered height. Each assertion identifies the control and dimension, including the computed minimum height so padding cannot mask a CSS regression. The test covers a plain preset button, all four nudge arrows, and the Move selector. The worktree changes are the test and this report. [Regression test](web/scripts/dialogTargets.test.ts#L34)

## Verification

Sunday, November 29, 2026 (UTC). Commands after installation ran from `web/`.

- **17:00** — Root `npm ci` passed, including the default prepare step. The audit found zero vulnerabilities.
- **17:01** — With the panel CSS from `afe99bc8c^`, `npx vitest run scripts/dialogTargets.test.ts -t 'DOS player'` failed as expected. All six controls had a computed minimum height of 28 px. The preset and four arrows rendered about 34.3 px tall, and Move rendered 28 px tall. The three unrelated tests were skipped by the name filter.
- **17:01** — After restoring the current CSS, `npx vitest run scripts/dialogTargets.test.ts` passed all four tests in headless Chromium. All six DOS player controls measured at least 44 × 44 px. The browser closed after the tests.
- `npx eslint scripts/dialogTargets.test.ts src/editor/editors/integrator/dosPlayer/playerPanel.css` passed with zero errors. ESLint issued its expected warning for the ignored CSS file.
- Including `../REPORT.md` in that ESLint command initially failed config discovery for the root Markdown file. Repeating it with `--config eslint.config.js` passed with zero errors. ESLint ignored the report outside its base path and the CSS file.
- **17:02** — `NODE_OPTIONS=--max-old-space-size=8192 npx tsc --noEmit -p .` passed.
- **17:02** — `npx prettier --check scripts/dialogTargets.test.ts src/editor/editors/integrator/dosPlayer/playerPanel.css ../REPORT.md` passed.

OpenAI Codex (GPT-6) extended the regression test and verified the existing fixes. No new third-party material was used.

## Suggested commit message

```text
Test both dimensions of DOS player touch targets

Cover the 44 px touch targets for preset buttons and all four nudge arrows.
Verify the Move selector keeps its 44 px minimum in short touch landscape.
```
