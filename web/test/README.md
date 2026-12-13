# Web regression tests

Vitest runs the tests here and beside the source modules. From `web/`, use
`../node_modules/.bin/vitest run <test paths>` for a focused check without the
`npm test` game-build lifecycle hook. Full suites go through `npm run heavy --`.
`web/vitest.config.ts` also includes `../games/**/*.test.ts`, so builder and bot
regressions beside game source run in the normal suite. Use `vitest run ../games`
from `web/` to run those tests alone. Full runs use at most two workers to leave CPU for
Chromium, Vite and game simulations. The fast suite uses Vitest’s default worker count.

`malformedReaders.test.ts` feeds every file reader and the importer cut, bit-flipped,
padded, huge-header and odd copies of real `cd/gameware` files (built by `malformedCases.ts`)
and requires each to return or throw a plain Error, quickly, without a big heap jump. A case
that fails today goes in its `KNOWN` list as an expected failure. `malformedFiles.test.ts`
keeps the cases `npm run fuzz:files` found; that seeded child-process runner is the place to
search for hangs, which an in-process test can't stop.

The matrix also covers legacy game packs, Pocket bundle tables, saved games and slot names,
editable high-score tables, project companions, backup archives, DOS text and FILE_ID.DIZ,
and exported HTML games. `src/export/malformedPage.test.ts` retains gzip and text-entity
regressions in `src/export/test-fixtures/malformed/`, beside the page readers.

`generatedGames.test.ts` round-trips 128 seeded games with linked scenes, maps,
block sets, characters, monsters and palettes. It also checks that each scene’s
file names and links resolve. From `web/`, replay a single game with
`npx vitest run test/generatedGames.test.ts -t 'seed 17$'`.
`formatProperties.test.ts` exercises individual file formats across a wider range
of field values.

`fakeProjectDb.ts` supplies an in-memory IndexedDB projects store for storage and
editor tests. Transactions run in creation order, including writes queued by a
read’s success handler before the transaction completes.

The app browser project shares one loopback Vite server from `test/appServer.ts`
and opens fresh browser contexts for each scenario. It uses the port Vite actually
bound, including when another checkout already occupies the preferred port.

`editorBrowser.ts` supplies a minimal DOM fixture for real editor integration
regressions. It starts its own loopback Vite server on an OS-assigned port by
default. A test can supply a starting port to try up to three consecutive ports.
It uses bundled Playwright Chromium and resolves SDK exports to this
checkout's source. No game builds, installed browser channel, or app-shell assets
are needed. The caller must close the fixture in `finally`; close also removes its
temporary Vite cache. The smoke test verifies that the server is stopped.
An optional `siteTheme` (`light` or `dark`) stores that site theme, and the
fixture page applies it itself with `editor.css`, so a reload keeps the palette
(await `fixtureReady(page)` after one); `colorScheme` stays the emulated OS
setting, which tests set opposite to prove the stored choice wins.

These fixtures prove the mounted editor behavior exercised by the test, not a
complete app-shell, accessibility, responsive-layout or real-device journey.
