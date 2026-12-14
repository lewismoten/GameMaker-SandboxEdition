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
npm run check:steady                               # opt-in slower-hands route tests on the built take-the-wheel, drop-down, and stick-man-stars disks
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
npm run check:replays [-- id ...]                  # replay title demos and walkthroughs on built disks, with a two-minute deadline per recording
npm run replay:log -- <log.jsonl> [--session id] [--out dir]  # replay a game the dev interaction log (the 🐵 switch) recorded, headless; checks each snapshot; PNG frames with --out; exits 1 on divergence
npm run verify:perf                            # performance budgets on a scratch production build (fast: bytes, requests, INP at 4x; 4g: LCP and ready per page and click), about 4-5 min; --only fast|4g; --update rewrites web/scripts/perfBudgets.json on purpose
(cd .. && npm run look -- [<shot>] [--out f.jpg] [--ocr] [--expect "text"])  # a snapshot or saved shot of a screen through the Ghost Jack camera bridge (127.0.0.1:8787); --ocr prints the text tesseract reads, --expect exits 1 unless it is there
npm run badges:similar                             # advisory: achievement badges that look alike in gray or to color-blind eyes; HTML report in .for-lewis/research/badges-similar/
npm run release:sbom -- <pages|engine|archives|tools> [version] [--out file]  # write a CycloneDX release attachment; relative output paths start where the command was run
npm run release:draft -- <pages|engine|archives|tools>  # pending fragments and legacy Unreleased notes, plus commit suggestions (prints; never writes)
npm run release:cut -- <target> <version>          # Unreleased becomes a dated version; sets a package's version
npm run release:check                              # a package whose src changed since its tag needs a fragment or Unreleased line (in root npm run verify)
npm run domains:check                              # every made-up domain is still unregistered (whois + DNS; needs network)
npm run dosbox                                     # dosbox/ (git-ignored) to mount as C: in DOSBox (open DOSBox or any window only when the maintainer is away)
npm run voice                                      # tour voice clips for new or changed lines (local Pocket TTS; -- --only <id> retakes one)
npm run voice:all                                  # every tour voice clip again
npm run voice:check                                # Whisper hears every tour clip and lists words said wrong (retake those)
npm run voice:setup                                # once: Kokoro (Gwinn's voice) into the git-ignored .narrate/
npm run video:transcript -- <youtube-id>      # the maintainer's own Library videos: captions and transcript from the audio (local only; needs yt-dlp, ffmpeg, whisper-cli, large-v3)
npm run voice:words [-- --only <word>]             # records each lexicon word in every voice that says it; lists what Whisper hears
npm run keys:dump -- <id>...                       # a built game's bound keys, joystick buttons, counters and sounds (how controls.json is written)
npm run touch:audit [-- <id>...]                   # controls.json against the keys the touch pad and buttons reach
npm run check:cyd [-- --out f.json --report f.md]  # advisory: how each public game suits the Pocket touch boards
npm run check:dialogs:sweep [-- --theme dark]      # finds dialogs by clicking every button, then checks they fit like check:dialogs
npm run editor:fit [-- --only map,music]           # each editor fits the viewport at several sizes and themes (exit 1 on sideways scroll)
npm run theme:check [-- --url u]                   # light, dark and auto theme storage and rendering in the real app
npm run check:viewer-close -- --base <url>         # closing the box viewer while Level Maps paint leaves no listener or blob URL
npm run desk:dast -- --base <url> --out <dir>      # the desk's room and props for the stranger look (both secret gates stay closed)
npm run docs:editor-shots -- --url <preview url>   # retake docs/editor.md and README screenshots from a scratch preview
npm run check:leaks -- [built-folder] [since-rev]  # leak sweep: secret game names, home paths, private notes, tokens
npm run songs:similar [-- --starters]              # advisory: songs that sound alike
(cd .. && npm run check:same-bytes -- --save before.json)  # then --compare before.json: did a refactor change a generated byte?
(cd .. && npm run roundtrip -- [<folder | .zip>])  # read each original file and write it back; counts identical, different and unreadable by type
(cd .. && npm run release:sizes)                   # a release's sizes against scripts/release/size-budgets.json
(cd .. && npm run already -- [--code] <task words>)  # earlier work on a task: searches commit history and local research notes; --code also searches tracked files
```

Each line above has its full options in its area's index: `web/scripts/README.md`, `scripts/README.md`
(the merge gate, worker bootstrap, branch triage, consumer check) or `games/kit/README.md`.
