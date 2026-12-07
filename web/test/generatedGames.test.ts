// Round-trip connected DOS files together so scene links, map cells, and frame pictures
// refer to assets from the same generated game. The Vitest case name is its replay seed.
import { deepStrictEqual } from 'node:assert/strict';
import { expect, it } from 'vitest';
import { GameFiles } from '@lewismoten/gamemaker-sandbox-engine/core/gameFiles';
import { RGB_BLUE, RGB_PURPLE, RGB_RED, RGB_YELLOW } from '@lewismoten/gamemaker-sandbox-engine/engine/showGraphic';
import {
  BACKBL,
  BLEN,
  BLOCK_COUNTS,
  CHARBL,
  MONBL,
  TRANSPARENT,
  newBlockSet,
  parseBlocks,
  serializeBlocks,
  type BlockKind,
} from '@lewismoten/gamemaker-sandbox-engine/formats/blocks';
import { MAXFRAME, emptyFrame, newCharacter, parseCharacter, serializeCharacter } from '@lewismoten/gamemaker-sandbox-engine/formats/character';
import { ADVTYPE, emptyScene, gameTitle, newGame, parseGame, serializeGame, type Game } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { LASTMM, MLEN, MWID, newMap, parseMap, reindexMonsters, serializeMap } from '@lewismoten/gamemaker-sandbox-engine/formats/map';
import { LASTMON, newMonsterSet, parseMonsters, serializeMonsters } from '@lewismoten/gamemaker-sandbox-engine/formats/monster';
import { PALETTE_SIZE, parsePalette, serializePalette } from '@lewismoten/gamemaker-sandbox-engine/formats/palette';
import { fromCp437, toCp437 } from '@lewismoten/gamemaker-sandbox-engine/text/cp437';
import { checkGame } from '../src/project/health';
import { mulberry32 } from '../src/seededRandom';

type PickIndex = (length: number) => number;

function blocksFor(kind: BlockKind, pick: PickIndex) {
  const blocks = newBlockSet(kind);
  for (const b of blocks) {
    if (kind === 'bbl') {
      b.pixels.fill(pick(256)); // Backgrounds may use color 255.
      b.touchBl = pick(BACKBL);
      b.nextBl = pick(BACKBL);
      b.ntime = 1 + pick(100);
      b.scorePts = pick(201) - 100;
    }
    // Leave a transparent border around each sprite.
    for (let y = 1; y < BLEN - 1; y++) {
      b.pixels.fill(pick(TRANSPARENT), y * BLEN + 1, (y + 1) * BLEN - 1);
    }
  }
  return blocks;
}

function characterFor(pick: PickIndex) {
  const chr = newCharacter();
  // Sequence 0 idles. Sequences 5 and 6 move right and left with the PC arrow keys.
  for (const [seq, scan, dx] of [
    [0, 0, 0],
    [5, 0x4d, 1],
    [6, 0x4b, -1],
  ]) {
    const s = chr.sequences[seq];
    s.key = scan << 8;
    const frames = 1 + pick(MAXFRAME);
    for (let i = 0; i < frames; i++) {
      s.frames[i] = {
        ...emptyFrame(),
        x: dx,
        orient: pick(8) | (pick(8) << 4),
        pic1: pick(CHARBL + 1),
        pic2: pick(CHARBL),
        pause: 1 + pick(8),
      };
    }
  }
  return chr;
}

// Compare the text DOS displays. The reader retains extra raw fields for byte-exact rewrites.
function gameFields(game: Game) {
  return {
    ...game,
    pool: undefined,
    poolOffsets: undefined,
    scenes: game.scenes.map((scene) => ({ ...scene, desc: fromCp437(scene.desc), descRaw: undefined })),
  };
}

it.each(Array.from({ length: 128 }, (_, seed) => seed))('round-trips a linked DOS game with seed %i', (seed) => {
  const random = mulberry32(seed);
  const pick: PickIndex = (length) => Math.floor(random() * length);
  const files = new GameFiles();
  function put<T>(name: string, value: T, write: (v: T) => Uint8Array, read: (bytes: Uint8Array) => T): string {
    const bytes = write(value);
    files.set(name, bytes);
    const loaded = read(bytes);
    deepStrictEqual(loaded, value, name);
    deepStrictEqual(write(loaded), bytes, name);
    return name;
  }

  const stem = 'g' + pick(0x10000000).toString(16);
  const palette = Uint8Array.from({ length: PALETTE_SIZE }, () => pick(64));
  palette.set([0, 0, 0, ...RGB_YELLOW, ...RGB_RED, ...RGB_BLUE, ...RGB_PURPLE]);
  const pal = put(stem + '.pal', palette, serializePalette, parsePalette);
  const blockFile = (kind: BlockKind) => put(stem + '.' + kind, blocksFor(kind, pick), serializeBlocks, (bytes) => parseBlocks(bytes, BLOCK_COUNTS[kind]));
  const bbl = blockFile('bbl');
  const cbl = blockFile('cbl');
  const mbl = blockFile('mbl');
  const chr = put(stem + '.chr', characterFor(pick), serializeCharacter, parseCharacter);
  const monsters = newMonsterSet();
  const enemy = pick(LASTMON);
  monsters[enemy].used = 1;
  monsters[enemy].pic[0] = [pick(MONBL), 1 + pick(8)];
  const mon = put(stem + '.mon', monsters, serializeMonsters, parseMonsters);

  const titles = ['Café', 'Niño', 'Castle', 'Façade'];
  const game = newGame(toCp437(titles[pick(titles.length)] + ' ' + stem));
  const levels = 1 + pick(4);
  const point = () => ({ x: pick(MLEN), y: pick(MWID) });
  let entrance = point();
  game.scenes[0].links[0] = { toScene: 2, from: { x: 0, y: 0 }, to: entrance };
  for (let level = 0; level < levels; level++) {
    const map = newMap();
    for (let i = 0; i < map.blocks.length; i++) map.blocks[i] = pick(BACKBL);
    const monsterY = (entrance.y + 2 + pick(MWID - 3)) % MWID;
    Object.assign(map.monsters[pick(LASTMM)], { monnum: enemy, curx: pick(MLEN), cury: monsterY });
    reindexMonsters(map);
    const mapFile = put('level' + level + '.map', map, serializeMap, parseMap);
    const scene = emptyScene(ADVTYPE);
    scene.desc = 'Level ' + (level + 1);
    scene.pos = { x: 30 + level * 60, y: 90 + pick(40) };
    scene.scroll.style = pick(3);
    scene.files.splice(0, 7, pal, mapFile, bbl, mon, mbl, chr, cbl);
    // The generated character can walk along this row to the exit.
    const exit = { x: (entrance.x + 1 + pick(MLEN - 1)) % MLEN, y: entrance.y };
    entrance = point();
    scene.links[0] = { toScene: level + 1 === levels ? 1 : level + 3, from: exit, to: entrance };
    game.scenes.push(scene);
  }

  const bytes = serializeGame(game);
  const loaded = parseGame(bytes);
  deepStrictEqual(gameFields(loaded), gameFields(game));
  deepStrictEqual(serializeGame(loaded), bytes);
  const gam = stem + '.gam';
  files.set(gam, bytes);
  expect(checkGame(files, gam)).toEqual([]);
});

// Editing must re-encode the loaded title rather than reuse its original raw bytes.
it('preserves a CP437 accent when a loaded game title is extended', () => {
  const loaded = parseGame(serializeGame(newGame(toCp437('é'))));
  loaded.scenes[0].desc += '!';
  const saved = serializeGame(loaded);
  // DataFileHeader (256), GratorHeader (6), then the first scene's desc at +23.
  expect(saved.subarray(256 + 6 + 23, 256 + 6 + 26)).toEqual(Uint8Array.of(0x82, 0x21, 0));
  expect(gameTitle(parseGame(saved))).toBe('é!');
});
