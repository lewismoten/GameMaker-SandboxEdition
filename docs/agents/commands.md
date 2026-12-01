# Command reference

The less common commands from `AGENTS.md`, moved here to keep what every session loads
short. They are binding exactly as before. Run them from `web/` unless a line says `(cd .. && ...)`.
The everyday commands (install, format, lint, typecheck, tests, game builds and checks,
`verify:changed`) stay in `AGENTS.md`.

```sh
npx vite-node ../games/<id>/tools/check.ts         # bot plays it; must win without losing a life
npx vite-node ../games/<id>/tools/walkthrough.ts   # re-record its walkthrough (uses { clips: true })
npx vite-node ../games/kit/clipCheck.ts <id>       # no voice clip cut off at a level start or end
npx vite-node ../games/kit/textfitCheck.ts <id>    # text fits its DOS screens
npx vite-node ../games/kit/hiddenView.ts <id>      # tin hearts and eggs are out of sight
npx vite-node ../games/kit/levelCheck.ts <id>      # the editor's Level check finds nothing new
npx vite-node ../games/kit/palCheck.ts [id]        # no byte-identical .pal files on a disk (the build merges them)
npx vite-node ../games/kit/tinHearts.ts check      # every heart is found when touched
npx vite-node ../games/kit/playtime.ts             # the only writer of box play hours
npx vite-node ../games/kit/versionCheck.ts         # a game changed since the last push to master has a higher version
npm run walk:auto -- <folder|.zip> [--budget ms-per-scene] [--game NAME.GAM] [--out w.json] [--basic-keys]  # the editor's walkthrough bot on any game; a table per scene; exits 1 if it didn't win; --basic-keys: arrows, Space and Enter only
npm run check:dialogs [-- --only id,id]          # every pop-up dialog fits 375×812, 390×844, 360×740 (and 844×390 as advice) with no scrolling, close and primary buttons in view, light and dark; exits 1 on a failure
npm run check:menus [-- --theme light|dark]        # the header's More and gear menus end on screen and scroll inside themselves at short phone and desktop sizes; exits 1 on a failure
npm run check:offline -- --dist <scratch production build>  # "Play offline" really works: downloads the copy, goes offline, then the web home, a Starter, the desk, the phone's recorded clips and the tour's voice work and no request fails; 3 to 6 minutes; needs a scratch `vite build --outDir` (through npm run heavy --)
npm run check:keys [-- id ...]                     # keyboard accessibility: each walkthrough's share of arrows/Space/Enter presses, its diagonals and other keys; suggestions
npm run editor:touch -- <route> [--out dir]       # touch audit of one editor route at iPad and iPhone sizes: controls under 44 px, overflow, axe, screenshots
npm run check:gestures -- [--route r] [--out dir]  # map editor touch gestures (pinch, pan, paint, stray stroke, long-press) with real touch events at iPad and iPhone sizes; PASS/FAIL per step; exits 1 on a FAIL
npm run check:audio-unlock -- [--engines webkit,chromium] [--page desk,home]  # desk makes its AudioContext outside input handlers and it runs after the first tap; headless WebKit is not iOS proof
npm run replay:log -- <log.jsonl> [--session id] [--out dir]  # replay a game the dev interaction log (the 🐵 switch) recorded, headless; checks each snapshot; PNG frames with --out; exits 1 on divergence
npm run verify:perf                            # performance budgets (bytes, requests, INP at 4x) on a scratch production build, about 70 s; --update rewrites web/scripts/perfBudgets.json on purpose
(cd .. && npm run look -- [<shot>] [--out f.jpg] [--ocr] [--expect "text"])  # a snapshot or saved shot of a screen through the Ghost Jack camera bridge (127.0.0.1:8787); --ocr prints the text tesseract reads, --expect exits 1 unless it is there
npm run badges:similar                             # advisory: achievement badges that look alike in gray or to color-blind eyes; HTML report in .for-lewis/research/badges-similar/
npm run release:sbom -- <pages|engine|archives|tools> [version] [--out file]  # write a CycloneDX release attachment; relative output paths start where the command was run
npm run release:draft -- <pages|engine|archives|tools>  # pending fragments and legacy Unreleased notes, plus commit suggestions (prints; never writes)
npm run release:cut -- <target> <version>          # Unreleased becomes a dated version; sets a package's version
npm run release:check                              # a package whose src changed since its tag needs a fragment or Unreleased line (in root npm run verify)
npm run domains:check                              # every made-up domain is still unregistered (whois + DNS; needs network)
npm run dosbox                                     # dosbox/ (git-ignored) to mount as C: in DOSBox (open DOSBox or any window only when Lewis is away)
npm run voice                                      # tour voice clips for new or changed lines (local Pocket TTS; -- --only <id> retakes one)
npm run voice:all                                  # every tour voice clip again
npm run voice:check                                # Whisper hears every tour clip and lists words said wrong (retake those)
npm run voice:setup                                # once: Kokoro (Gwinn's voice) into the git-ignored .narrate/
npm run video:transcript -- <youtube-id>      # the maintainer's own Library videos: captions and transcript from the audio (local only; needs yt-dlp, ffmpeg, whisper-cli, large-v3)
```
