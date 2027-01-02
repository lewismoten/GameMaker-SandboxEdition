# @lewismoten/gamemaker-sandbox-tools

Tools for creating and checking native RSD Game-Maker data, without
game assets. ES modules with TypeScript declarations; Node.js **22.12+**. Runtime npm
dependencies are `@lewismoten/gamemaker-sandbox-engine` **^3.2.0** and
`@lewismoten/gamemaker-sandbox-archives` **^3.2.0**.

Releases are published to GitHub Packages, which asks for a token even for public packages. Map the scope to that registry in `.npmrc`:

```ini
@lewismoten:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}
```

npm reads the token from the `NODE_AUTH_TOKEN` environment variable. On GitHub, create a personal access token (classic) with the `read:packages` scope (Settings → Developer settings → Personal access tokens → Tokens (classic)), then set the variable in the shell you install from, or from a secret in CI:

```sh
export NODE_AUTH_TOKEN=<your token>
```

Keep the token itself out of `.npmrc` and anything you commit. If the variable is unset or the token is wrong, npm stops with `E401 Unauthorized`; a token without `read:packages` gets `403 Forbidden`.

Then install:

```sh
npm install --save-dev @lewismoten/gamemaker-sandbox-tools
```

This package ships ES modules. The examples use `import` and top-level `await`, so in Node.js save them as `.mjs` files or set `"type": "module"` in your `package.json`.

There is **no root import**. Import a subpath. `drawing`, `simulation`, `formats/*`,
`audio-files`, `mesh/trinketTool` and most `kit/*` modules reject browser imports. The
browser-safe kit modules are `kit/dastImage`, `kit/dastSymmetry`, `kit/tar`, `kit/peResources`,
`kit/fliShrink`, `kit/blockRoles`, `kit/levelGen`, `kit/flashMeter`, `kit/blockTimers`, `kit/ticks`
and the `kit/laser*` modules except `kit/laserStock` and `kit/laserPreview`. Other entries include
browser-safe APIs; PNG and compressed tar output need `CompressionStream`. Filesystem
helpers such as `kit/disk`, `kit/photo`, `kit/png`, `kit/laserPreview` and
`mesh/trinketTool` need Node.

## Main entries

`fillPolygon(canvas, points, (x, y) => colorIndex)` is available from `drawing` and
`kit/pixels`. Give it a `Pixels` canvas and an ordered list of `[x, y]` vertices.
It closes the last edge automatically and fills concave shapes using the even-odd rule.
Each row samples edges at `y + 0.5` and fills from the rounded left crossing up to
the rounded right crossing, exclusive. The callback runs in row order, including
covered coordinates outside the canvas. Only in-bounds pixels are written.

`drawing` exports `Pixels`, `PaletteBuilder`, fonts, text rendering, compositing, shading,
transforms and cartoon reels. Native format subpaths re-export engine codecs:
`formats/blocks`, `character`, `cmf`, `fli`, `fliLimits`, `game`, `gif`, `graphicScripts`,
`map`, `monster`, `palette`, `recording`, `sound`, and `voc` (each prefixed `formats/`).

```ts
import { Pixels } from '@lewismoten/gamemaker-sandbox-tools/drawing';
import { emptyBlock, serializeBlocks } from '@lewismoten/gamemaker-sandbox-tools/formats/blocks';

const blocks = Array.from({ length: 150 }, (_, i) => emptyBlock(i));
blocks[0].pixels.set(new Pixels(20, 20, 1).px);
const data = serializeBlocks(blocks);
```

`audio` exports `song`, `blankSong`, `sbi`, `INSTRUMENTS`, `tune`, speaker effects and
sample synthesis, without playback devices. `kit/vocRate` (also exported by `audio`)
measures Hann-windowed signal energy above supplied cutoffs and lowers plain PCM
VOC rates with a centered 32-source-sample Hann-windowed sinc filter (cutoff 0.45
× output rate), rounding back to 8-bit PCM. Other VOC encodings and rates that
would increase or fall below the type-1 floor stay unchanged. Callers own the
content classification and quality threshold. `images` exports indexed PNG encoding,
`crc32`, `medianCutRgba`, `Pixels`, transforms and painting helpers.

The PNG writers in `image/png`, `kit/dastImage` and `kit/png` share internal chunk
framing in `src/pngChunks.ts`. The first two also share `CompressionStream` compression;
`kit/png` keeps synchronous Node compression. This helper is not a public entry point.

```ts
import { song, INSTRUMENTS } from '@lewismoten/gamemaker-sandbox-tools/audio';
import { encodePng } from '@lewismoten/gamemaker-sandbox-tools/images';

const cmf = song(120, [{ channel: 0, instrument: INSTRUMENTS.piano, notes: 'C4 q, E4 q, G4 h' }]);
const png = await encodePng({
  width: 1, height: 1, pixels: Uint8Array.of(1),
  palette: new Uint8Array(768).fill(63), // 256 × RGB, six-bit VGA levels
});
```

`simulation` exports `Sim`, `GameSim`, `readDisk`, `diskSim`, `newCharInfo`,
`TICKS_PER_SECOND`, scene initialization, route assertions and `GameSimState`.
It provides headless checks; a bot win does not establish playability.

```ts
import { GameSim, readDisk } from '@lewismoten/gamemaker-sandbox-tools/simulation';

const sim = new GameSim(readDisk('./disk'), 1); // caller's complete DOS game directory
const before = sim.snapshot();
sim.restore(before);
```

`iso9660` exports `createIso(entries, { volume, date?, application? })`, returning an
ISO 9660 image with Rock Ridge long names, Unix modes and symbolic links. Folders are
implied or supplied without data or a link. It works in Node and browsers.

```ts
import { createIso } from '@lewismoten/gamemaker-sandbox-tools/iso9660';

const iso = createIso([
  { path: 'README.TXT', data: new TextEncoder().encode('How to play'), mode: 0o644 },
], { volume: 'GAME', date: new Date('2000-01-01T00:00:00Z') });
```

## Checks and build helpers

- `kit/dastImage`: true-color `Pix` pictures, six-bit VGA `fromIndexed`, `toPng`,
  `silhouette`, `rotate`, `shrink`, `grid`, `rotationSheet` and `shelfSheet` for picture
  review. PNG output uses `CompressionStream`; no canvas is required.
- `kit/dastSymmetry`: `findSwastikaLike(picture, allowEdge?)` returns candidate `Hit`
  bounds, color mask, quarter-turn match and mirror match. It tests connected shapes,
  contrast and arm tips. Pinwheels and some frets also match; findings are suggestions
  for human review, and the heuristic cannot judge a picture's meaning or context.
  Game selection, file reading and review policy belong to callers.
- `kit/flashMeter`: `FlashMeter(fps = 60)` measures general and red flashes in
  320×200 indexed frames with 6-bit VGA palettes. Call `push(pixels, palette)` for
  each frame and `reset()` at scene boundaries; `general.worst` and `red.worst`
  report `{ flashes, at, area }` for the busiest second. `AREA` is the minimum
  changed screen share and `MAX_FLASHES` is three. `LocalFlashMeter` also reports
  the busiest 20×20 spot as `{ flashes, at, x, y }`, without the area rule.
  These are suggestions to inspect, not verdicts: screen size and viewing distance
  are unknown, and scrolling patterns or a walking hero can register as flashing.

- `kit/blockTimers`: `applyBlockTimers(blocks, resolve, timed)` applies named
  `{ name, next, ticks }` records after the caller finishes its block set. It resolves
  both names, assigns `nextBl` and `ntime` in record order, and returns the same
  array. Tick values are preserved, including zero and fractions; later records for
  the same block win. The caller supplies name lookup and its errors propagate.
  For a Book, use `applyBlockTimers(book.finish(), (name) => book.n(name), timed)`.
- `kit/ticks`: `ticks(seconds, { rate?, round? })` converts seconds using the engine's
  PIT interrupt rate divided by eight (`TICKS_PER_SECOND`, about 18.209 Hz). Rounding
  defaults to `round`; `floor`, `ceil` and `none` are also available. Pass `rate: 18`
  or `rate: 18.2` to preserve an existing game's chosen clock.
  `segmentedBar({ segments, ticksPerSegment })` returns timing entries in drain order:
  `{ index, remaining, start, end, duration }`. Alternatively supply `totalTicks` and
  optional `round` to distribute ticks by cumulative boundaries, preserving the final
  deadline. Segment boundaries default to no rounding. Names, block insertion order,
  artwork, warning phases, terminal frames and loop resets stay with the caller.
  For example, `segmentedBar({ segments: 5, totalTicks: 103, round: 'floor' })`
  yields durations of 20, 21, 20, 21 and 21 ticks.
- `fli-check`: `fliCheck(files)` accepts engine `GameFiles`' `get` and `byExtension`
  methods and returns warning findings for PLAYGAME animation decoder limits. It works
  in Node and browsers, reads no project metadata, and leaves accepting suggestions to callers.
- `kit/pathAt`: `pathAt(path, row)` interpolates a column along descending `[row, column]` points, returning the final column when no segment contains the row. The path must contain at least one point; an empty array throws an `Error` with the message `pathAt requires at least one point`.
- `kit/levelGrid`: `new Grid(width, height)` starts a blank map in block coordinates. Paint it with `put`, `fill`, `row` and `col`, then pass `rows()` to the map builder.
- `kit/mumble`: `syllablesFromText` turns text into a repeatable pattern of nonsense syllables. Render them with `mumble` for samples or `mumbleVoc` for an 8-bit mono VOC.
- `kit/eventLog`: `recordEvents(SimClass, run)` logs a headless `GameSim`'s key edges, touched cell changes, score changes, scene changes, deaths and game end as an `EventLog` (`presses(scan, scene?)`), patching the class only while `run` runs; `scanOf`/`nameOf` map key names ("Enter") and scan codes. Each `touch` event gives the scene, tick, map coordinates (`x`, `y`) and block numbers (`from`, `to`). Touches retain their order within a tick and precede its score total and scene result. Rules over the log live in `games/kit/intentRules.ts`.
- `kit/blockRoles` and `kit/levelGen`: role-based seeded map generation. The latter
  exports `generate`, `generatePlatform`, `heroPhysics`, `capability`, `proveResult` and
  `reachFrom(area, physics, start, locksOpen, options?)`. The reach model tracks touched
  and standing cells; `{ route: true }` enables `routeTo(cell)`. It treats space above the
  generated rectangle as unknown and rejects moves through ledges that require uncertain
  engine correction. Its proof does not judge monsters or fun. Node callers can also import individual modules under `kit/levelGen/`.
  - `grid` supplies the seeded random stream, cell codes and distance fills shared by the generators.
  - `needs` lists the block roles each layout requires and which extra roles it can use.
  - `dungeon` joins rooms with corridors so every room is reachable.
  - `forest` keeps the largest connected stretch of open ground and can add a trail from entry to exit.
  - `castle` puts a dungeon keep inside a walled courtyard with a south gate.
  - `interior` lays out homes and shops with a clear lane from the door.
  - `furnish` places furniture only where the hero can still reach the open floor and each piece.
  - `props` places keys before their locks and checks that the hero can reach the pickups.
  - `town` connects building doors to a street and proposes links to shops and homes.
  - `overworld` joins sites by roads over land and returns their doors as proposed scene links.
  - `jumpModel` reads the hero’s movement from the character file and computes jump and fall arcs tick by tick.
  - `platformReach` follows those moves through a grid and records where the hero can land and what cells the hero can touch.
  - `platformCap` measures the hero’s gap and step limits on small test grids.
  - `platform` sizes obstacles from those limits and retries with an easier layout if the reach check fails.
- `kit/fliShrink`: `fliReport`, decoding/encoding, lossless sparse palettes and optional
  lossy shrink steps with visibility scores. `kit/fliClips` splits clips; `kit/fadeOut`
  adds palette fades; `kit/recordedDemo` builds native demos.
- `kit/tar`: `createTar`, `createTarGz`, `readTar`, with Unix modes and ustar prefixes.
- `kit/peResources`: `readResources` and `writeResources` read and replace a Windows program's
  (PE file's) resources without a compiler; `writeResources` grows the `.rsrc` section, moves
  base relocations after it and updates sizes and the checksum. It refuses signed programs
  and other data directories after the resources. `peLayout`, `buildResourceSection`,
  `peChecksum`, `RT` and the `MACHINE_*` constants are exported too. No dependencies.
- `audio-wav`: `encodeWav` writes a mono WAV from 8-bit unsigned or 16-bit signed PCM;
  `toPcm8` and `toPcm16` turn float samples into either. `parseWav` reads the format and
  sample bytes in either chunk order and throws for format tags other than PCM (1).
  `pcm8Wav` reads only mono 8-bit PCM. These functions have no dependencies and work in Node and browsers.
- `audio-files`: `decodeAudioFile`, `audioFileToVoc`. Matching mono unsigned 8-bit PCM WAV
  decodes directly; other inputs/resampling require separately installed FFmpeg on PATH
  or `ffmpegPath`. VOC defaults to 11025 Hz and a 65535-byte cap; oversize output throws.

Laser helpers use millimeters and take caller-supplied designs:

- `kit/laserJoints`: `jointOutline`, `outlineFromRects`, `offsetPoly`, rectangle and rotation helpers.
- `kit/laserNest`: `nest` and `nestProblems` cut small parts from the empty middles of hollow ones (first-fit circle packing with a 2 mm wood gap), `boundingRadius`.
- `kit/laserLayout`: kerf-adjusted `Part` with compensated `cutBounds`, `BED`, `PART_GAP`, `packRows`,
  and `STOCK`/`STOCK_MARGIN` for Proofgrade 6 × 12, 8 × 12, 12 × 12 and 12 × 20 inch sheets.
  `packStock` packs with quarter turns inside the cutter margins; `placePart` copies a placement without SVG transforms.
  Packing throws when a part cannot fit. Call `Part.close()` to check spacing.
- `kit/laserStock`: `packKitStock` nests small solid pieces in polygonal or round cut-out holes before
  stock packing; `stockFitting` returns sheet counts for all four sizes using the same layout;
  `stockProblems` checks every operation and its hairline against cutter margins. Hole nesting uses
  unturned bounding rectangles with one level of guests; root pieces and their guests may turn together.
  Layouts are deterministic heuristics, not guaranteed minimum sheet counts.
- `kit/laserSvg`: `LaserSheet`, operation colors and shape types; `.svg(title)` writes SVG.
- `kit/laserPixels`: pixel engraving, straight/arc text, bitmap toning and ink bounds.
- `kit/laserClearance`: `tooClose` reports element pairs below supplied gaps; `cutSpacingProblems` checks exact compensated
  cut-path distances, and `engravingRegionProblems` checks convex engraving in circular or annular regions.
- `kit/laserPreview`: Node raster previews; it re-exports `pngFromRgb` from `kit/png`.
- `kit/png`: Node PNG output for previews: `writePng` (indexed pixels through a 6-bit VGA palette,
  scaled, clear pixels as a checkerboard), `pngFromRgb` (24-bit RGB bytes), `pngFromRgba` (8-bit RGBA bytes)
  and `blockSheet`; and
  `decodePng`, which reads an 8-bit gray, RGB, palette or RGBA PNG (not interlaced) back to RGBA.

## Other subpaths

| Entry                             | Public surface                                                                    |
| --------------------------------- | --------------------------------------------------------------------------------- |
| `text`, `microFont`, `colors`     | CP437 and micro glyphs, `renderText`, lighting, RGB/HSV and ramps                 |
| `palettes`                        | `libraryDefaultPalette`, `PALETTE_PRESETS`, `createPalettePreset`                 |
| `menu-version`                    | `stampMenuVersion` and `MenuVersionSpot`                                          |
| `gif-shrink`                      | `shrinkGif`, smaller GIFs preserving PLAYGAME's display                           |
| `block-merge`, `look-alike`       | `mergeBackgroundSets`, `findLookAlikes`, `applyFold`                              |
| `color-reduce`, `palette-reserve` | `reduceBlocks`, `planRanges`, `syncRange` and scoring helpers                     |
| `delta`                           | File/version diffs, patch application and `deltaSize`                             |
| `disk-diff`, `release-notes`      | `diffDisks`, `formatDiff`, `releaseNotes` and summaries                           |
| `music/*`                         | `music/compose`: CMF composition and instrument presets                           |
| `image/*`                         | `png`, `animatedGif`, `surface`: encoding and indexed painting                    |
| `embroidery/*`                    | Designs, stitch compilation, DST/EXP/PES readers/writers, validation and previews |
| `mesh/*`                          | Distance fields, mesh generation/checks, STL/3MF, color bodies and trinket output |
| `pack/*`                          | `meshPack`, `threeMfPack`: lossless mesh packing                                  |
| `kit/*`                           | Drawing, text, palette, song, disk, simulation, layout and build helpers          |

`shrinkGif` returns `undefined` when the file is not a GIF or cannot shrink without changing
what PLAYGAME shows. Otherwise it returns an object, not bytes:

```ts
import { readFileSync, writeFileSync } from 'node:fs';
import { shrinkGif } from '@lewismoten/gamemaker-sandbox-tools/gif-shrink';

const gifBytes = readFileSync('picture.gif');
const result = shrinkGif(gifBytes); // { bytes: Uint8Array, from: number, to: number } | undefined
if (result) writeFileSync('smaller.gif', result.bytes); // from and to are palette sizes
```

Wildcard paths expose existing modules, not arbitrary filenames. The
[public source tree](https://github.com/lewismoten/GameMaker-SandboxEdition/tree/master/web/packages/tools/src)
and [export map](https://github.com/lewismoten/GameMaker-SandboxEdition/blob/master/web/packages/tools/package.json)
list their modules and signatures. All non-test `mesh/*` modules are public, including
`fieldTrinket`, `figureShapes`, `pixelFigure`, `sdfShapes`, `strokeText`, `trinketKinds`
and `voxel`; `mesh/mesh` exports types only. Test modules (`mesh/*.test`) are private.
The packed-package check imports every advertised mesh module. Embroidery compilation requires finite, positive stitch steps.
A fill pass can generate up to 50,000 rows. A pattern can contain up to 100,000 stitch
records, including jumps, trims, color changes and the end marker. The same 100,000-point
limit applies to intermediate stitch paths. Embroidery output has not been tested on a real machine;
sew a test on scrap before using a design.

## Development and license

Run `npm run build` or `npm pack` in the package folder. `npm run check` type-checks the source and tests. `npm test` runs
that check and the package's Vitest suite. `npm run verify` runs the same type check,
builds the package and checks the packed output in a temporary consumer. Standalone
builds use only package-owned source and declared dependencies. Repository development
uses root `npm ci`; root `npm run verify:packages` checks isolated builds with packed
sibling dependencies. See the
[monorepo guide](https://github.com/lewismoten/GameMaker-SandboxEdition/blob/master/docs/monorepo.md)
and [release guide](https://github.com/lewismoten/GameMaker-SandboxEdition/blob/master/docs/package-releases.md).

The tarball includes JavaScript, declarations, README, changelog,
[LICENSE](https://github.com/lewismoten/GameMaker-SandboxEdition/blob/master/web/packages/tools/LICENSE)
and [NOTICE.md](https://github.com/lewismoten/GameMaker-SandboxEdition/blob/master/web/packages/tools/NOTICE.md).
Source is MIT licensed; no game assets or decoder binaries are bundled.

## Tiled signs

`kit/tiledSignFont` draws compact and micro sign letters and wraps micro text at word boundaries.

`kit/tiledSigns` exports `buildTiledSigns(texts, options)` and `stampTiledSign(map, x, y, sign, postHeight = 1, options = {})`.
Supply every sign from every level together as a record of `{ rows: string[][], post?: boolean }`.
Each row is a line: chunks are joined without tile padding, whitespace becomes single spaces,
and lowercase becomes uppercase. Letters pack continuously across tile boundaries, with each
line centered horizontally and vertically. One-line boards occupy one block row, including
their top and bottom rails. Shared side tiles contain the edges and corners; the interior width
is the smallest that fits the text plus margins (without rounding to an odd width).
The result contains `blocks: Map<string, Pixels>` and `signs` with named-block boards and optional centered posts. Even-width boards use two adjacent half-post tiles (`post.block`
and optional `post.rightBlock`); `stampTiledSign` stamps both. Custom name remappers must
preserve and remap both fields.
Identical rendered tiles, including split letters, are deduplicated across all signs.
`include: ["roomA.start", "roomA.exit"]` selects a map’s signs from the complete vocabulary.
Call once per map when rooms have separate block sets; omitted signs allocate no tiles, and
each call still enforces `maxBlocks`. Names and pixel deduplication are local to each call.
`post: false` omits the post for a wall sign.

Pass six palette indices in `colors` (`background`, `paper`, `ink`, `wood`, `highlight`, `shadow`),
optional `glyphs` for game-owned symbols, and `maxBlocks` for the remaining block budget (0–100; default 100).
Unsupported glyphs, empty rows and budget overflow throw errors.
`lettersPerBlock: 5` (default) or `4` uses the project's 3×5 micro font; `3` enlarges it to
6×10 pixels with uniform 2×2 source pixels for readability at native game size.
Large letters advance seven pixels, with three-pixel spaces; wrapping measures rendered
pixels rather than character counts. `compact: true` instead uses four 4×8 letters
per block with one-pixel stems and open counters, spaced five pixels across and nine down.
Compact boards pack lines into the smallest whole-block height that leaves three-pixel rails;
the same side borders and centered post are shared. Omit `lettersPerBlock` or set it to `4` in compact mode.
`maxWidth` caps the **total** board width in blocks, including both side tiles. Words wrap at spaces; explicit rows remain line breaks. A sign's own
`maxWidth` overrides the option. A word too wide for the available interior throws instead of
being clipped or split. Custom `glyphs` remain 3×5 patterns; compact punctuation and symbols
retain their native 3×5 pixels inside the 4×8 cell, while uppercase letters and digits use the compact letterforms.
Centered fragments can cost more unique tiles.
Add the returned pictures to your block set with the game's passable-background rules, once for the whole game or separately for each map selected by `include`.
The stamp helper accepts any map with `set(x, y, blockName)`; taller posts reuse the same centered tile or pair.
Both `stampTiledSign` and `stampMicroPlaques` accept a final `{ maxPostHeight }` option,
measured in 20-pixel blocks. When `postHeight` exceeds this limit, the whole post is
omitted so the board floats; it is never shortened. For stacks, the distance is measured
from the bottom plaque. Omit the option for unlimited post heights (the existing behavior),
or use `{ maxPostHeight: 1 }` for a one-block limit. A zero limit always floats the mount.
Post heights and explicit limits must be nonnegative integers.

`font: 'micro'` opts into Lewis Moten’s two-line 3×5 boards. Text flows continuously
across the whole board: N blocks hold 4N characters per line, with a one-pixel gap.
Lines wrap only between words and are centered horizontally; each block row holds two
vertically centered lines (a final unpaired line is centered alone). The smallest width
that fits the words and two lines is chosen automatically. For example, `MONSTERS WALK A PATH`
uses three blocks and reads `MONSTERS / WALK A PATH`; `JUMP OVER IT` uses two and reads
`JUMP / OVER IT`. Explicit rows remain line breaks. One frame surrounds the whole board,
with a one-pixel highlight/shadow border and clean wood corners, without additional side tiles.
`maxWidth` (at least 1 here) caps the board width; additional line pairs continue on another
block row, and a word wider than the cap throws. Micro signs refine the default N, M, W
and Q forms; N uses a four-pixel capital with a diagonal, and W and M use five-pixel forms
when the whole line fits inside the frame (18 pixels on a single block). Remaining N/W/M
use three-pixel capital forms, spending spare pixels from left to right. Custom glyphs
remain intact. The shared `microFont` includes all eight arrows, with the existing
right/left arrow pixels preserved. Do not combine this option with `compact` or
`lettersPerBlock`. Existing font selection stays the default.

`stampMicroPlaques(map, x, y, plaques, postHeight = 1)` places a vertical stack of
one-row micro plaques of the same width (one or two blocks). Plaques touch vertically,
sharing only the bottom plaque's centered post. Set height to zero to float the stack;
a positive height requires the bottom plaque to have a post. Different widths are
rejected because their centers lie on different tile alignments.
