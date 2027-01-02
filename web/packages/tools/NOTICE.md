# Notices

This development toolkit is extracted from Game-Maker: Sandbox Edition by Lewis Moten, released under the MIT License. It owns the drawing and audio builders and headless reference simulation; shared native format codecs, runtime types and CP437 font data come through its declared engine dependency, and archive support through its declared archives dependency.

The reference engine is a TypeScript port of RSD Game-Maker 3.0 by Recreational Software Designs: G. Andrew Stone, G. Oliver Stone, Oliver Stone Jr. and Joan Stone. Andy Stone released the original source under the MIT License in 2014. The original copyright notice is retained in LICENSE. Peter Savage wrote the original Sound Blaster voice-file and joystick routines.

## Fonts

- **8×8 ASCII and selected CP437 glyphs:** Daniel Hepper's [font8x8](https://github.com/dhepper/font8x8), specifically `font8x8_basic`, `font8x8_ext_latin`, `font8x8_greek`, and `font8x8_misc`. Each upstream header declares **Public Domain** and credits **Marcel Sondaar** and **International Business Machines (public domain VGA fonts)** as its basis. See the [upstream source header](https://github.com/dhepper/font8x8/blob/master/font8x8_basic.h). This data is used in `web/packages/engine/src/gfx/font8x8.ts` and the marked entries of `web/packages/engine/src/gfx/cp437Glyphs.ts`, exposed here through `FONT8X8` and `FONT_CP437`.
- **Additional CP437 glyphs:** the other symbols and box-drawing glyphs in `web/packages/engine/src/gfx/cp437Glyphs.ts` were drawn for Game-Maker: Sandbox Edition using **Anthropic Claude Opus 5.5**, under **Lewis Moten's** direction, and are distributed under the project's **MIT License**. These additions were not copied from IBM's ROM; the full 256-glyph table combines them with the public-domain data above.
- **3×5 micro font (`MICRO_GLYPHS`):** the project's small sign font, introduced in `games/teddy/draw.ts` by **Lewis Moten using Anthropic Claude Opus 5.5**, then maintained in `games/teddy/src/art/draw.ts`. Its provenance is recorded in [commit 7241036f49cab9dea52f58541e30ce6c9ce86052](https://github.com/lewismoten/GameMaker-SandboxEdition/commit/7241036f49cab9dea52f58541e30ce6c9ce86052). It is distributed under the project's **MIT License**, not the public-domain dedication of Hepper's font. **OpenAI Codex (GPT-6/6.1)** extracted the table into this toolkit's `src/microFont.ts` and added the reusable rendering APIs under Lewis's direction.

## Polygon fill

Lewis Moten and Anthropic Claude Opus 5.5 created the original polygon fill for Teddy’s cast cartoon. OpenAI Codex (GPT-6.2 Astra) moved it into `kit/pixels` and added regression tests and documentation. The code is distributed under the project’s MIT License.

## Path interpolation

`src/kit/pathAt.ts` was written for Ride Along with Anthropic Claude Sonnet 5.5 under Lewis Moten’s direction, and moved into this toolkit by OpenAI Codex (GPT-6.1 Terra). OpenAI Codex (gpt-6.1-terra) added the empty-path error contract and regression test (Q708). It is distributed under the project’s MIT License.

## Other formats and tooling

The lighting presets were written for this project. GIF, FLI, Creative Voice File, Creative Music File, and ZIP/PNG support follow their respective file formats; CRC-32 uses the reflected polynomial 0xEDB88320.

The underlying web port and game-building tools were written with Anthropic Claude Opus 5.5 under Lewis Moten's direction. OpenAI Codex (GPT-6/6.1) prepared the toolkit packaging, consumer migration, documentation, and verification under his direction.

No game-specific artwork, palettes, characters, recordings, or complete games are included. Consumers supply and credit their own content.

## ISO 9660 and Rock Ridge

`src/iso9660.ts` implements the ISO 9660 disk layout described by ECMA-119, with
System Use Sharing Protocol (SUSP, IEEE P1281) and Rock Ridge Interchange Protocol
(RRIP, IEEE P1282) entries for long names, Unix modes and symbolic links.
These are format references; no third-party implementation code is included.
The writer was written for this project with Anthropic Claude Opus 5.5 under Lewis Moten's
direction and is distributed under the project's MIT License. OpenAI Codex moved
the writer and its tests into this package and added the fixed-image SHA-256
regression check under his direction.

## Windows program resources

`src/kit/peResources.ts` reads and writes the resource section of Windows programs as
described by Microsoft's [PE Format specification](https://learn.microsoft.com/en-us/windows/win32/debug/pe-format)
([archived specification](https://web.archive.org/web/20261207132422/https://learn.microsoft.com/en-us/windows/win32/debug/pe-format)).
That is a format reference; no third-party implementation code is included. The module was written for this project with
Anthropic Claude Opus 5.5 under Lewis Moten's direction and is distributed under the
project's MIT License. Claude Opus 5.5 moved it into this package and added its tests on a
made-up program.

## Optional source audio conversion

`audio-files` invokes an independently installed [FFmpeg](https://ffmpeg.org/) executable
by the FFmpeg developers; no FFmpeg code or binary is included in this package. FFmpeg is
LGPL-2.1-or-later, or GPL-2.0-or-later when its GPL components are enabled; see its
[licensing information](https://ffmpeg.org/legal.html). FLAC is the lossless audio format
maintained by Xiph.Org; its [FAQ](https://xiph.org/flac/faq.html)
([archived FAQ](https://web.archive.org/web/20261214030637/https://xiph.org/flac/faq.html)) describes sample-exact
compression. The process wrapper and VOC conversion APIs were implemented with OpenAI
Codex under Lewis Moten's direction, using this project's existing native VOC encoder.

The WAV writer and readers (`audio-wav`) use RIFF/WAVE chunk layout and PCM format fields
from [Microsoft's WAVEFORMATEX documentation](https://learn.microsoft.com/en-us/windows/win32/api/mmeapi/ns-mmeapi-waveformatex)
([archived documentation](https://web.archive.org/web/20261117144611/https://learn.microsoft.com/en-us/windows/win32/api/mmeapi/ns-mmeapi-waveformatex)).
No Microsoft implementation code is included. The mono 8-bit reader (`pcm8Wav`) was
implemented with OpenAI Codex under Lewis Moten's direction. The writer and `parseWav` were
written by Claude Opus 5.5 under Lewis Moten's direction for the web app, given chunk bounds
checks by OpenAI Codex, and moved here by Claude Opus 5.5. In review, Claude Opus 5.5
independently found format tag and chunk order defects in `parseWav` and found that TypeScript
verification skipped the tools package's tests. OpenAI Codex (GPT-6.2 Astra) fixed the parser,
added regression tests and included the package's tests in TypeScript verification.
All of it is distributed under this project's MIT License.

## PNG reader

`decodePng` in `src/kit/png.ts` follows the chunk layout, filters and color types of the
[PNG specification (W3C)](https://www.w3.org/TR/png/)
([archived specification](https://web.archive.org/web/20261203223606/https://www.w3.org/TR/png/)).
No third-party implementation code is included. It was written for this project's badge look-alike check by Claude Sonnet 5.5 under
Lewis Moten's direction and moved here by Claude Opus 5.5. OpenAI Codex (GPT-6.1 Sol) fixed rejection
of unsupported interlaced images and wrote the Adam7 regression test. It is distributed under this
project's MIT License.

The RGBA writer `pngFromRgba` in the same file was written for this project's trinket renders and
badge look-alike report with Anthropic Claude, then moved here by Claude Opus 5.5 under Lewis
Moten's direction, sharing one chunk writer with `writePng` and `pngFromRgb`. It is distributed
under this project's MIT License.

OpenAI Codex (GPT-6), directed by Lewis Moten, consolidated the PNG writers' chunk framing
and browser compression in `src/pngChunks.ts` and added the browser-writer regression tests
and documentation. This code is distributed under the project's MIT License.

## Additional micro-font glyphs and variants

The extended rounded repertoire and square technical-label variant are project-owned
font data by Lewis Moten using Anthropic Claude Opus 5.5, under this project's MIT License.
They consolidate the existing tables in the public games' art helpers (including the
expanded punctuation in `games/brief/src/art/draw.ts` and `games/blaster/src/art/draw.ts`,
and the cent sign in `games/year2000/src/art/font.ts`). The square face originated in
[the original Ohm Sweet Ohm drawing helpers](https://github.com/lewismoten/GameMaker-SandboxEdition/commit/1a746bffa).
OpenAI Codex consolidated the data and APIs under Lewis Moten's direction.
These fonts are distinct from the separately credited public-domain CP437 glyphs above.

## Shared rendering methods and stroke lettering

The rounded stroke lettering in `kit/sdftext` is project font data by Lewis Moten using
Anthropic Claude Opus 5.5, introduced with the original software-rendered logo helpers
([source commit](https://github.com/lewismoten/GameMaker-SandboxEdition/commit/7bb0e7b7c)).
It is distributed under the project's MIT License, alongside the project-owned rendering,
quantization, synthesis and object-building code extracted from `games/kit`. OpenAI Codex
consolidated these modules and their consumers under Lewis Moten's direction.

Method references: Paul S. Heckbert, _Color Image Quantization for Frame Buffer Display_
([author's publication list](https://www.cs.cmu.edu/~ph/);
[archived list](https://web.archive.org/web/20261208235320/https://www.cs.cmu.edu/~ph/)), for median-cut quantization;
John C. Hart, _Sphere Tracing: A Geometric Method for the Antialiased Ray Tracing of
Implicit Surfaces_ ([paper](https://graphics.stanford.edu/courses/cs348b-20-spring-content/uploads/hart.pdf);
[archived paper](https://web.archive.org/web/20260930144338/https://graphics.stanford.edu/courses/cs348b-20-spring-content/uploads/hart.pdf)),
for distance-based sphere tracing. The implementations and project font data here use
the project's MIT License.

## Original CD Library palette

`src/palettes.ts` embeds a byte-for-byte copy of `cd/gameware/library/default.pal`
from the original RSD Game-Maker CD, by Recreational Software Designs (G. Andrew
Stone, G. Oliver Stone, Oliver Stone Jr. and Joan Stone). It is distributed under
the original project's MIT License; this package retains that license in `LICENSE`.
[Source palette](https://github.com/lewismoten/GameMaker-SandboxEdition/blob/master/cd/gameware/library/default.pal).
OpenAI Codex packaged this data and the fresh-copy API under Lewis Moten's direction.

## Ready-made palette reference data

`src/palettePresetData.ts` contains RGB swatches adapted to six-bit VGA by OpenAI Codex
under Lewis Moten's direction. Analog console colors are reference approximations, not
a claim that every television or hardware revision produces identical RGB. No third-party
font, image, emulator or generator executable is bundled with these swatches.

- Atari 2600 NTSC and PAL: Ricardo Cancho Niemietz, 2008, released by the author into the
  public domain (with unrestricted-use fallback). Swatches sampled at the centers of the
  16×8 color charts; NTSC retains 128 hardware slots, including one duplicated RGB value;
  PAL's repeated gray columns are removed to give 104 slots. Sources and release statements:
  [NTSC](https://commons.wikimedia.org/wiki/File:Atari2600_NTSC_palette.png)
  ([archived](https://web.archive.org/web/20260520231304/https://commons.wikimedia.org/wiki/File:Atari2600_NTSC_palette.png)),
  [PAL](https://commons.wikimedia.org/wiki/File:Atari2600_PAL_palette.png)
  ([archived](https://web.archive.org/web/20251112102517/https://commons.wikimedia.org/wiki/File:Atari2600_PAL_palette.png)).
- NES: Persune, Pally, MIT No Attribution (MIT-0), copyright 2024 Persune. The first 64 RGB
  entries (no emphasis) of `docs/NESDev/2C02G_U_wiki.pal` are reduced to 54 distinct swatches.
  [Source at commit 9635e9b71505f969014c7efa15dca3ba35ade871](https://github.com/Gumball2415/pally/blob/9635e9b71505f969014c7efa15dca3ba35ade871/docs/NESDev/2C02G_U_wiki.pal)
  ([archived](https://web.archive.org/web/20270101075834/https://github.com/Gumball2415/pally/blob/9635e9b71505f969014c7efa15dca3ba35ade871/docs/NESDev/2C02G_U_wiki.pal)),
  [license](https://github.com/Gumball2415/pally/blob/9635e9b71505f969014c7efa15dca3ba35ade871/LICENSE)
  ([archived](https://web.archive.org/web/20270101075717/https://github.com/Gumball2415/pally/blob/9635e9b71505f969014c7efa15dca3ba35ade871/LICENSE)).
- Commodore 64 NTSC CXA2025 reference: Groepaz, unrestricted free use, including
  redistribution, commercial use and modification; attribution appreciated. Sixteen
  color-bar centers sampled from the reference, with color 0 normalized to menu black.
  [Author's reference](https://hitmen.c02.at/linked/c64_ntsc_cxa2025.bmp.png)
  ([archived](https://web.archive.org/web/20230429145235/https://hitmen.c02.at/linked/c64_ntsc_cxa2025.bmp.png)),
  [permission and provenance](https://commons.wikimedia.org/wiki/File:C64_ntsc_cxa2025.bmp.png)
  ([archived](https://web.archive.org/web/20261105123551/https://commons.wikimedia.org/wiki/File:C64_ntsc_cxa2025.bmp.png)).

The RGBI and SMS bit mappings are project-owned MIT implementations of hardware facts,
referencing IBM's _Technical Reference: Options and Adapters_, volume 2, April 1984
([manufacturer's manual](https://bitsavers.org/pdf/ibm/pc/cards/Technical_Reference_Options_and_Adapters_Volume_2_Apr84.pdf);
[archived manual](https://web.archive.org/web/20260104103123/https://bitsavers.org/pdf/ibm/pc/cards/Technical_Reference_Options_and_Adapters_Volume_2_Apr84.pdf)),
and Maxim / SMS Power contributors' [palette documentation](https://www.smspower.org/Development/Palette)
([archived documentation](https://web.archive.org/web/20260927090249/https://www.smspower.org/Development/Palette)).
Monochrome ramps, the EGA skin/hair additions and LCD-green approximations were designed
for this project by Lewis Moten using OpenAI Codex, under the project's MIT License.

Pally's MIT-0 license:

```text
MIT No Attribution

Copyright 2024 Persune

Permission is hereby granted, free of charge, to any person obtaining a copy of this
software and associated documentation files (the "Software"), to deal in the Software
without restriction, including without limitation the rights to use, copy, modify,
merge, publish, distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED,
INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A
PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT
HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, extracted the portable Level check
animation findings and their tests using this project's existing engine decoders.

OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten, implemented `kit/tiledSigns` (November 14, 2026), its tests and documentation,
modeled on this project's Stick Man Stars signs by Lewis Moten / Claude Sonnet 5.5, using the
existing project micro font (MIT).

Selective VOC spectral measurements and the Hann-windowed sinc rate reducer (`src/kit/vocRate.ts`) were implemented by **OpenAI Codex (GPT-6.1 Sol)**, directed by Lewis Moten, under the project’s **MIT License**, matching this project’s November 2026 audio study.

`kit/flashMeter` follows the W3C's WCAG 2 relative luminance and success criterion 2.3.1 thresholds, as published; no W3C code included.

OpenAI Codex fixed and tested Starter card overflow detection.

OpenAI Codex (gpt-6.1-sol) completed the mesh runtime entries and wrote the runtime and packed-package regression checks.

Claude Sonnet 5.5 (Anthropic), directed by Lewis Moten, wrote most of the level generator
(`kit/levelGen`), the lossless mesh and 3MF packs (`pack/*`), the shading kit's `rampShift`
and row dithering, and the bot event log (`kit/eventLog`), and moved `kit/laserNest` and
`kit/mumble` into this toolkit. OpenAI Codex (GPT-6.2 Astra), directly and through Hermes
Agent, directed by Lewis Moten, fixed trinket build validation, cleanup and case-only ID
changes, and compact sign margins.
OpenAI Codex (GPT-6.2 Astra) added recording of touch-driven map cell changes to
`kit/eventLog` and wrote the regression tests.
Claude Sonnet 5.5 (Anthropic), directed by Lewis Moten, also wrote the DAST picture
helpers (`kit/dastImage`, `kit/dastSymmetry`): silhouettes, turns, contact sheets and the
search for swastika-like shapes. OpenAI Codex (GPT-6.1 Sol), directed by Lewis Moten,
moved them into this toolkit and extracted the shared DOS tick timing (`kit/ticks`).
Hermes Agent running OpenAI Codex GPT-6.2 Astra made the DAST debug output safe in browser
bundles.
Hermes Agent running OpenAI Codex GPT-6.1 Terra kept generated jumps inside known map
boundaries under his direction.
OpenAI Codex (gpt-6.2-astra) documented the level generator modules and tiled sign font helpers in the package README.
