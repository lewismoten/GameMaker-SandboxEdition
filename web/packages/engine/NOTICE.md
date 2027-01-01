# Notices for @lewismoten/gamemaker-sandbox-engine

This package contains the browser game engine and audio worklet from
[Game-Maker: Sandbox Edition](https://github.com/lewismoten/GameMaker-SandboxEdition).
It is licensed under the MIT License; see [LICENSE](LICENSE). It contains no games,
site editor, DOS executables, or native player shells.

## Source and contributors

- **RSD Game-Maker** was created by G. Andrew (Andy) Stone, G. Oliver Stone,
  Oliver Stone Jr., and Joan Stone for Recreational Software Designs. Andy Stone
  released its source under the MIT License in 2014. The browser engine follows
  that source and its game file formats, including the behavior of its CMF music
  player. The original project is at
  [gandrewstone/GameMaker](https://github.com/gandrewstone/GameMaker).
- **Peter (Pete) Savage** wrote Game-Maker's Sound Blaster voice-file routines
  (`code/GM/SOUNDC.C`). The engine follows their playback rules: a new sound cuts off
  the one playing (`src/audio/engine.ts`), and the whole file is read at once and must
  fit in memory (`src/engine/slowPc.ts`, `src/engine/scene.ts`). The VOC reader in
  `src/formats/voc.ts` follows Creative Labs' voice file format instead, which
  Creative's own driver decoded in DOS.
- **Game-Maker: Sandbox Edition** is Lewis Moten's fork. Its TypeScript web port
  was written with Claude Opus 5.5 (Anthropic), directed and reviewed by Lewis.
  This npm package was extracted and documented with OpenAI Codex (GPT-6) in
  Visual Studio Code, directed by Lewis.
  OpenAI Codex also fixed and tested decoding of the CP437 house glyph in DOS text files.
  OpenAI Codex (GPT-6.2 Astra) fixed PCM voice serialization and tested generated voices, indexed GIFs, and high-score tables.
  OpenAI Codex (GPT-6) added the character position observer used by the native replay audit and documented the key values it reports.
  OpenAI Codex (gpt-6.1-sol) capped scene disk charges at the DOS read sizes and tested padded files on scene entry and restore.
  OpenAI Codex (gpt-6.1-sol) fixed exit-tick voice reads and wrote the fake-clock regression tests.
  OpenAI Codex (GPT-6.2 Astra) found and fixed DOS player color patches accepting inherited selector names and sparse RGB arrays, and wrote the regression tests.
  Claude Sonnet 5.5 (Anthropic), directed by Lewis Moten, wrote the "Run like a" slow-PC
  speed presets and their timing tests, and the size checks that stop GIF, VOC and game
  files from asking for more memory than they could hold.
  Hermes Agent running Claude Opus 5.5 charged scene-load disk reads on those presets, and
  Hermes Agent running OpenAI Codex GPT-6.1 Sol kept FM music moving during those reads and
  fixed CP437 decoding of parsed DOS text, both directed by Lewis Moten.

## Data, formats, and hardware

- **8×8 text font:** `font8x8_basic`, `font8x8_ext_latin`, `font8x8_misc`, and
  `font8x8_greek` by Daniel Hepper are public domain. They supply the ASCII and
  selected code page 437 glyphs in `src/gfx/font8x8.ts` and `src/gfx/cp437Glyphs.ts`.
  The upstream headers also credit Marcel Sondaar and International Business Machines
  (public domain VGA fonts) as their basis. [Source](https://github.com/dhepper/font8x8).
  The remaining CP437 symbols and box-drawing glyphs were drawn for this project with
  Anthropic Claude Opus 5.5 under Lewis Moten's direction and are distributed under the
  project's MIT License; they were not copied from IBM's ROM.
- **GIF:** Graphics Interchange Format is a format and trademark of CompuServe
  Incorporated. The engine implements GIF decoding from the format description.
- **FLI:** Autodesk Animator's animation format, implemented from its public
  documentation. Autodesk Animator is a product of Autodesk, Inc.
- **Sound Blaster formats:** CMF, VOC, and SBI are Creative Technology Ltd.
  formats. The CMF player follows RSD Game-Maker's `SBMUSIC.C` and the behavior
  of Creative's SBFMDRV driver. The VOC decoder's Creative ADPCM tables refer
  to the Sound Blaster DSP behavior documented in
  [DOSBox's `sblaster.cpp`](https://github.com/joncampbell123/dosbox-x/blob/master/src/hardware/sblaster.cpp)
  ([archived](https://web.archive.org/web/20270101075953/https://github.com/joncampbell123/dosbox-x/blob/master/src/hardware/sblaster.cpp))
  (GPL-2.0-or-later).
- **OPL2 / YM3812:** Yamaha Corporation's FM synthesis chip. The engine's
  emulation was written for this project from the chip's published register
  documentation.

The package does not bundle DOSBox, Creative software, or Autodesk software.

## Incremental JPEG decoding

The JPEG decoder follows ITU-T Recommendation T.81 (1992), by CCITT/ITU and the
Joint Photographic Experts Group: [specification](https://www.w3.org/Graphics/JPEG/itu-t81.pdf).
This is a format reference; the recommendation's text and diagrams are not bundled.
The existing AC-refinement procedure identifies libjpeg's `decode_mcu_AC_refine` as its
algorithm reference (Independent JPEG Group, Thomas G. Lane and contributors;
[IJG License](https://github.com/libjpeg-turbo/libjpeg-turbo/blob/main/README.ijg)).
This software is based in part on the work of the Independent JPEG Group.
No libjpeg C source or binaries are bundled. Incremental block visibility and atomic
MCU updates were corrected with OpenAI Codex (GPT-6), directed by Lewis Moten, under
this project's MIT License.

## Color-vision simulation

The [project notice](https://github.com/lewismoten/GameMaker-SandboxEdition/blob/develop/NOTICE.md#third-party-formats-trademarks-and-code) credits Machado, Oliveira and Fernandes for the simulation matrices and identifies the CIELAB, CIE76 and sRGB formulas used by the engine.
