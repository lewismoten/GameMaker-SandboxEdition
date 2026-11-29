# Sitemap and robots audit report

Sunday, 2026-11-29 (EST). This overwrites the earlier tracked Q485 to Q488 report at this path (it is still in git history).

## Earlier work

`git log` on this branch has no sitemap work. Two newer audits than the 2026-11-12 baseline existed (Nov 22: 185 URLs; Nov 24 recheck: 213 URLs, both passed). Neither grepped the secret games against the crawler files, and both are older than the Nov 26 to 27 web player and SEO commits. So they didn't fully cover this item, and I ran a fresh audit. The full findings are in the maintainer's research notes (`seo/2026-11-29-sitemap-audit.md`).

## Result

**PASS, with one tooling fix.** Scratch build of `a29118b2c`: 219 HTML files, 213 unique sitemap URLs. That is unchanged since Nov 24; the +28 since Nov 12 is the Art Courses and Programmer's Guide pages.

- Every URL uses `https://lewismoten.github.io/GameMaker-SandboxEdition/`, matches an exact-case file, and returns 200 with identical bytes in a local subpath preview. Broken, case-mismatched, trailing-slash or stale entries: 0.
- Wrong-case controls (`Library.html`, `Play-sample.html`) return 404.
- `robots.txt` is unchanged: allow all, disallow `standalone.html`, absolute sitemap URL.
- Secret games (`lark`, `bakers`, their titles and variants): 0 hits in `sitemap.xml`, `robots.txt`, `llms.txt` and `scoop.xml`. `play-lark.html` and `play-bakers.html` are not built (404). In Chromium, `play.html?game=lark` and `?game=bakers` say "That game isn't in the catalog" and don't name the game.
- Redirects: there are no `_redirects` or `404.html` files and no Vite redirect rules. In Chromium, `#/dos` → `dos.html`, `#/dos/sample` → `dos.html?game=sample`, and bare `play.html` → root. All pass.
- Deep links: 15 representative URLs (desk root, DOS, play pages, Guide, Library, courses, chapters, cast, magazine, downloads) return 200.

## Fixed (proven bug in the audit tool, not in the site)

`web/scripts/seoAudit.mjs` reported 3 false problems on `web-player.html`. Commit `3a608948c` deliberately removed that downloadable copy's canonical address and og:url, so a copy hosted elsewhere doesn't claim this site's URL, but the audit still required both.

- Before: `node web/scripts/seoAudit.mjs <build>` → `problems 3` (`no canonical`, `missing or inconsistent og:url`, `expected one canonical`).
- After: `problems 0`. The audit now treats `web-player.html` as portable. It skips those checks and instead flags `portable page names an address` if a canonical or og:url comes back.
- Regression test in `web/scripts/seoAudit.test.ts`. It passes with the fix and fails against the old `seoAudit.mjs` (checked by swapping the file back).
- No sitemap or robots generation code changed. No release fragment: this is a development-only audit script.

## Verified myself

`npm ci`, the scratch build, the Python preview check (every URL), the secret grep, seoAudit before and after, the Chromium redirect checks, and `npx vitest run scripts/seoAudit.test.ts` (6 passed). Prettier and ESLint pass on the two changed files. `tsc --noEmit -p .` passes; the first run crashed out of memory and passed with an 8 GB heap.

## Inferred, not checked

That live GitHub Pages behaves like the local preview (not fetched today). That the Nov 26 canonical removal was intended, going by its commit message, test and release fragment.

## Cleanup

Both preview servers and the browser ran in-process and closed. Nothing is left running, and port 5173 was not touched. The scratch build and scripts are in `/tmp/sitemap1129/`. I also updated the item's `last:` line in `recurring-housekeeping.md`.

## Uncommitted changes

`web/scripts/seoAudit.mjs`, `web/scripts/seoAudit.test.ts` and `REPORT.md`.

Suggested commit:

```
Housekeeping: sitemap audit; seoAudit accepts the portable web player without a canonical

The 2026-11-29 audit found 213 sitemap URLs, all exact-case 200s, and no secret games.
seoAudit flagged web-player.html, whose canonical and og:url 3a608948c removed on
purpose. It now skips those checks for that page and flags them if they return.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```
