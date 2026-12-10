// Every file reader and the importer, given cut, bit-flipped, padded, huge-header and odd copies of real original
// files: each must return or fail with a plain, readable Error, quickly and without a runaway heap. A reader may
// return for damaged data (fixed-layout DOS files are zero-padded, as PLAYGAME read them); a RangeError or TypeError
// from deep inside, a slow case or a big heap jump fails. Known failures are listed in KNOWN, as expected failures,
// until their own fix; their inputs are rebuilt here from the named source and mutation.
import { describe, expect, it } from 'vitest';
import { classify, declared, mutants, real, type Field, type Mutant } from './malformedCases';
import { BLOCK_COUNTS, parseBlocks } from '@lewismoten/gamemaker-sandbox-engine/formats/blocks';
import { parseCharacter } from '@lewismoten/gamemaker-sandbox-engine/formats/character';
import { parseCmf } from '@lewismoten/gamemaker-sandbox-engine/formats/cmf';
import { readSong } from '@lewismoten/gamemaker-sandbox-engine/formats/cmfSong';
import { buildPreview } from '@lewismoten/gamemaker-sandbox-engine/formats/cmfPreview';
import { applyFliFrame, newFliCanvas, parseFli } from '@lewismoten/gamemaker-sandbox-engine/formats/fli';
import { decodeFliFrames } from '@lewismoten/gamemaker-sandbox-engine/formats/fliFrames';
import { parseGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { decodeGif } from '@lewismoten/gamemaker-sandbox-engine/formats/gif';
import { decodePartialJpeg } from '@lewismoten/gamemaker-sandbox-engine/formats/jpeg';
import { decodePartialGif } from '@lewismoten/gamemaker-sandbox-engine/formats/gifProgressive';
import { parseBackdrop, parseSlideList, textLines } from '@lewismoten/gamemaker-sandbox-engine/formats/graphicScripts';
import { parseHighScores } from '@lewismoten/gamemaker-sandbox-engine/formats/highscore';
import { parseMap } from '@lewismoten/gamemaker-sandbox-engine/formats/map';
import { parseMonsters } from '@lewismoten/gamemaker-sandbox-engine/formats/monster';
import { parsePalette } from '@lewismoten/gamemaker-sandbox-engine/formats/palette';
import { parseRecording } from '@lewismoten/gamemaker-sandbox-engine/formats/recording';
import { parseSoundSet } from '@lewismoten/gamemaker-sandbox-engine/formats/sound';
import { decodeVoc } from '@lewismoten/gamemaker-sandbox-engine/formats/voc';
import { createZip, listZip, readZip } from '@lewismoten/gamemaker-sandbox-archives/project/zip';
import { unpackGames } from '@lewismoten/gamemaker-sandbox-archives';
import { decodePack, encodePack } from '@lewismoten/gamemaker-sandbox-archives/pack';
import { encodeWav, parseWav, toPcm8 } from '@lewismoten/gamemaker-sandbox-tools/audio-wav';
import { decodePart, encodePart, joinPart, zipDataRanges } from '../src/project/zipParts';
import { decodeKeys } from '../src/walkthrough/format';
import { parseSave, parseSlotNames } from '../src/project/saveData/saveGame';
import { parseHighScoreTable } from '../src/project/saveData/highScores';
import { parseCompanion } from '../src/project/companion';
import { readFileIdDiz } from '../src/project/fileIdDiz';
import { readBackup } from '../src/backup/file';
import { readBundle, writeBundle } from '../src/export/pocketFile';
import { gameFromPageHtml } from '../src/project/importPage';
import { fillPage, GAME_MARK, type SinglePageGame } from '../src/export/singlePage';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

/** Per-case time limit. Most cases take well under a millisecond; the slowest (a doubled FLI's frames, a game folder
 * import) take a few. The limit is generous so a loaded machine doesn't fail a fast reader. */
const LIMIT_MS = 250;

const fli = real('donut/black.fli');
// The CD has no JPEGs; the desk BBS gallery's baseline and progressive pictures stand in.
const bbs = (name: string) => new Uint8Array(readFileSync(resolve(__dirname, '../public/bbs', name)));
const voc = real('donut/mu12.voc');
const toBase64 = (b: Uint8Array) => Buffer.from(b).toString('base64');
// A small ZIP of real files, its split-ZIP part and a walkthrough's key stream, for the readers of those.
const zip = await createZip(
  ['variety.pal', 'donut.snd', 'donutc.lst'].map((n) => ({ name: n, data: real('donut/' + n) })),
  new Date(1994, 0, 1),
);
const zpart = encodePart(
  zip,
  zipDataRanges(zip).map(([o, l], i) => [o, l, `blob${i}`]),
);
const keys = new Uint8Array(Buffer.from('AU14zQNNHs0DTQM5CLkXzQNNCDkIuSjNA00SzQZN', 'base64'));
/** A .zpart whose JSON header declares a joined size of 2^40 bytes, with an honest length field. */
const zpartHuge = (() => {
  const head = new TextEncoder().encode(JSON.stringify({ size: 2 ** 40, shared: [] }));
  const b = new Uint8Array(9 + head.length);
  b.set([0x47, 0x4d, 0x5a, 0x50, 1]);
  new DataView(b.buffer).setUint32(5, head.length, true);
  b.set(head, 9);
  return b;
})();
const blobs = new Map(zipDataRanges(zip).map(([o, l], i) => [`blob${i}`, zip.slice(o, o + l)]));
const gameFolder = ['donut.gam', 'donut1.map', 'donut.bbl', 'donut.chr', 'donut.mon', 'donut.snd', 'variety.pal'];
const gam = real('donut/donut.gam');
const entries: [string, Uint8Array][] = [['donut.gam', gam]];
const saved = (name: string) => new Uint8Array(readFileSync(resolve(__dirname, 'fixtures/saves', name)));
const page = (bytes: Uint8Array, enc: SinglePageGame['enc']) =>
  fillPage(GAME_MARK, {
    v: 1,
    id: 'test',
    title: 'Test',
    gam: 'donut.gam',
    enc,
    files: [['donut.gam', gam.length]],
    data: toBase64(bytes),
  });

type Read = (b: Uint8Array) => unknown;
const playFli: Read = (b) => {
  const a = parseFli(b);
  const canvas = newFliCanvas(a);
  for (let i = 0; i < Math.min(a.frames.length, 20); i++) applyFliFrame(a, i, canvas);
};
const importFolder: Read = (b) =>
  unpackGames(
    gameFolder.map((name) => {
      const data = name === 'donut.gam' ? b : real('donut/' + name);
      return { path: 'donut/' + name, size: data.length, read: () => Promise.resolve(data) };
    }),
  );

// Declared counts, lengths and offsets per format (see each reader's header layout).
const FLI_FIELDS: Field[] = [
  [0, 4],
  [6, 2],
  [8, 2],
  [10, 2],
  [128, 4],
  [134, 2],
];
const VOC_FIELDS: Field[] = [
  [20, 2],
  [27, 3],
];
const GIF_FIELDS: Field[] = [
  [6, 2],
  [8, 2],
];
const CMF_FIELDS: Field[] = [
  [6, 2],
  [8, 2],
  [36, 2],
];
// Local header sizes and name length; the end record's entry counts, directory size and offset.
const ZIP_FIELDS: Field[] = [
  [18, 4],
  [22, 4],
  [26, 2],
  [-14, 2],
  [-12, 2],
  [-10, 4],
  [-6, 4],
];
const ZPART_FIELDS: Field[] = [[5, 4]];

// reader name -> [source file(s), how to read, declared fields]; the wrong-type case uses the next reader's source.
const READERS: [string, Uint8Array[], Read, Field[]?][] = [
  ['parseGame', [real('donut/donut.gam'), real('glub/glub.gam')], parseGame],
  ['parseMap', [real('donut/donut1.map')], parseMap],
  ['parseBlocks (backgrounds)', [real('donut/donut.bbl')], (b) => parseBlocks(b, BLOCK_COUNTS.bbl)],
  ['parseBlocks (characters)', [real('donut/donut.cbl')], (b) => parseBlocks(b, BLOCK_COUNTS.cbl)],
  ['parseCharacter', [real('donut/donut.chr')], parseCharacter],
  ['parseMonsters', [real('donut/donut.mon')], parseMonsters],
  ['parseSoundSet', [real('donut/donut.snd')], parseSoundSet],
  ['parsePalette', [real('donut/variety.pal')], parsePalette],
  ['parseCmf', [real('bcuda/gmopeni.cmf')], parseCmf, CMF_FIELDS],
  ['readSong + buildPreview', [real('bcuda/gmopeni.cmf')], (b) => buildPreview(readSong(b)), CMF_FIELDS],
  ['parseFli', [fli], parseFli, FLI_FIELDS],
  ['playFli', [fli], playFli, FLI_FIELDS],
  ['decodeFliFrames', [fli], decodeFliFrames, FLI_FIELDS],
  ['decodeGif', [real('donut/load.gif')], decodeGif, GIF_FIELDS],
  ['decodePartialGif', [real('donut/load.gif')], decodePartialGif, GIF_FIELDS],
  ['decodePartialJpeg', [bbs('GWINN.JPG'), bbs('TEDDY.JPG')], decodePartialJpeg],
  ['decodeVoc', [voc], decodeVoc, VOC_FIELDS],
  ['parseSlideList', [real('donut/donutend.lst')], parseSlideList],
  ['parseBackdrop', [real('houses/houses.bkd')], parseBackdrop],
  ['textLines', [real('donut/donuts.txt')], textLines],
  ['readFileIdDiz', [real('donut/donuts.txt')], readFileIdDiz],
  ['parseHighScores', [real('glub/glub.his')], parseHighScores],
  ['parseHighScoreTable', [real('glub/glub.his')], parseHighScoreTable],
  ['parseSlotNames', [saved('2026-12-04-develop-34f3e6fcf/SAVNAMES.DAT')], parseSlotNames],
  ['parseSave', [saved('blaster-game0.sav')], parseSave],
  ['parseCompanion', [saved('2026-12-04-develop-34f3e6fcf/MINE.GMC.json')], parseCompanion],
  ['parseRecording', [real('nebula/demo.rec')], parseRecording],
  ['parseWav', [encodeWav(toPcm8(decodeVoc(voc).samples), 11025)], parseWav],
  ['listZip', [zip], (b) => listZip(b), ZIP_FIELDS],
  ['readZip', [zip], (b) => readZip(b), ZIP_FIELDS],
  ['unpackGames (zip)', [zip], (b) => unpackGames(b), ZIP_FIELDS],
  ['zipDataRanges', [zip], zipDataRanges, ZIP_FIELDS],
  ['decodePart', [zpart], decodePart, ZPART_FIELDS],
  ['joinPart', [zpart], (b) => joinPart(b, (name) => blobs.get(name) ?? new Uint8Array(0)), ZPART_FIELDS],
  ['decodeKeys', [keys], (b) => decodeKeys(toBase64(b))],
  ['decodePack', [encodePack(entries)], decodePack],
  ['unpackGames (pack)', [encodePack(entries)], (b) => unpackGames(b)],
  [
    'readBundle',
    [writeBundle(entries)],
    readBundle,
    [
      [4, 4],
      [40, 4],
      [44, 4],
    ],
  ],
  ['gameFromPageHtml (gzip)', [gzipSync(gam)], (b) => gameFromPageHtml(page(b, 'gzip'))],
  ['gameFromPageHtml (HTML)', [new TextEncoder().encode(page(gam, 'raw'))], (b) => gameFromPageHtml(new TextDecoder().decode(b))],
  ['readBackup', [saved('2026-12-04-develop-34f3e6fcf/game-maker.gmbackup')], readBackup, ZIP_FIELDS],
  ['unpackGames (folder, damaged .gam)', [real('donut/donut.gam')], importFolder],
];

/** Hand-made cases for what the mutations above don't reach. */
const EXTRA: Record<string, [string, Uint8Array][]> = {
  joinPart: [['declared joined size 2^40', zpartHuge]],
  // A delta byte that says another follows, at the end of the stream: it once looped forever.
  decodeKeys: [['unterminated delta', Uint8Array.of(0x80)]],
};

/** `reader|mutation` cases that fail today, each with what it does. They run as expected failures (it.fails), so a
 * fix shows up as a failing test to move out of this list. */
const KNOWN: Record<string, string> = {};

describe.each(READERS.map(([name, sources, read, fields = []], i) => ({ name, sources, read, fields, other: READERS[(i + 1) % READERS.length][1][0] })))(
  'malformed $name',
  ({ name, sources, read, fields, other }) => {
    it('reads its untouched source', async () => {
      for (const s of sources) expect((await classify(() => read(s), LIMIT_MS)).verdict).toBe('returned');
    });
    const cases: [string, Mutant][] = sources.flatMap((s, si) =>
      [...mutants(s, other), ...declared(s, fields)].map((m): [string, Mutant] => [si ? `${m.kind} (#${si + 1})` : m.kind, m]),
    );
    for (const [label, bytes] of EXTRA[name] ?? []) cases.push([label, { kind: label, bytes }]);
    for (const [label, m] of cases) {
      const known = KNOWN[`${name}|${label}`];
      (known ? it.fails : it)(`${label}${known ? ` (known: ${known})` : ''}`, async () => {
        const o = await classify(() => read(m.bytes), LIMIT_MS);
        expect(o.verdict === 'returned' || o.verdict === 'clear', `${o.verdict} in ${o.ms.toFixed(1)} ms: ${o.message}`).toBe(true);
      });
    }
  },
);
