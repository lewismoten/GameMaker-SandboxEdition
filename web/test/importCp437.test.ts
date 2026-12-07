// Imported DOS titles cross the binary parser, archive discovery and linked import boundaries.
import { expect, it } from 'vitest';
import { gameTitle, newGame, parseGame, serializeGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { fromCp437, toCp437 } from '@lewismoten/gamemaker-sandbox-engine/text/cp437';
import { cString, latin1Text, Reader, textBytes, Writer } from '@lewismoten/gamemaker-sandbox-engine/formats/binary';
import { newSoundSet, parseSoundSet, serializeSoundSet } from '@lewismoten/gamemaker-sandbox-engine/formats/sound';
import { parseHighScores, serializeHighScores } from '@lewismoten/gamemaker-sandbox-engine/formats/highscore';
import { parseBackdrop, parseSlideList, serializeBackdrop, serializeSlideList } from '@lewismoten/gamemaker-sandbox-engine/formats/graphicScripts';
import { unpackGame as unpackArchive } from '@lewismoten/gamemaker-sandbox-archives';
import { unpackGame } from '../src/linkIn/unpack';
import { Project } from '../src/editor/core/project';

it('decodes parsed CP437 accents as well as the JET DRIVER frame without changing DOS bytes', async () => {
  for (const [raw, title] of [
    ['\xb3 JET DRIVER \xb3', 'JET DRIVER'],
    ['Caf\x82 \x81 \xab', 'Café ü ½'],
    ['Plain game', 'Plain game'],
  ]) {
    const game = newGame();
    game.scenes[0].desc = raw;
    const bytes = serializeGame(game);
    expect(gameTitle(parseGame(bytes))).toBe(title);
    expect(serializeGame(parseGame(bytes))).toEqual(bytes);
    const input: [string, Uint8Array][] = [['jet.gam', bytes]];
    expect((await unpackArchive(input.map(([path, data]) => ({ path, size: data.length, read: async () => data })))).name).toBe(title);
    const linked = await unpackGame(input);
    expect(linked.title).toBe(title);
    expect(Project.fromFiles(linked.files).name).toBe(title);
    expect((await unpackGame(input, { name: '│ Café 日本語 ³ │' })).title).toBe('│ Café 日本語 ³ │');
  }
});

it('displays CP437 byte strings and stops C strings at NUL', () => {
  expect(fromCp437(cString(Uint8Array.of(0xb3, 0x82, 0x81, 0xab, 0, 65)))).toBe('│éü½');
});

it('preserves every byte through the shared text reader and writer', () => {
  const bytes = Uint8Array.from({ length: 256 }, (_, byte) => byte);
  const text = latin1Text(bytes);
  expect([...text].map((ch) => ch.charCodeAt(0))).toEqual([...bytes]);
  expect(textBytes(text)).toEqual(bytes);
  expect(toCp437(fromCp437(text))).toBe(text);
});

it('keeps every non-NUL CP437 byte when fixed strings are edited, padded or truncated', () => {
  for (let byte = 1; byte < 256; byte++) {
    const raw = Uint8Array.of(byte, 0, 0xa5, 0xff);
    const text = new Reader(raw).cstr(raw.length);
    expect(text.charCodeAt(0)).toBe(byte);
    expect(new Writer().cstrOver(text, raw, raw.length).toBytes()).toEqual(raw);
    expect(new Writer().cstrOver(text + '!', raw, raw.length).toBytes()).toEqual(Uint8Array.of(byte, 0x21, 0, 0));
    expect(new Writer().cstr(text + '!more', 3).toBytes()).toEqual(Uint8Array.of(byte, 0x21, 0));
  }
  const full = Uint8Array.of(0x82, 0xff);
  expect(new Writer().cstrOver(cString(full), full, full.length).toBytes()).toEqual(full);
  expect(new Reader(Uint8Array.of(0x82)).cstr(3)).toBe('\x82');
});

it('preserves CP437 in rebuilt scene filename pools, sound names and high scores', () => {
  const raw = toCp437('é');
  const game = newGame(raw);
  game.scenes[0].files[0] = raw + '.gif';
  const loaded = parseGame(serializeGame(game));
  loaded.scenes[0].files[0] = 'x' + loaded.scenes[0].files[0];
  expect(parseGame(serializeGame(loaded)).scenes[0].files[0]).toBe('x' + raw + '.gif');

  const sounds = newSoundSet();
  sounds.digital[0] = raw;
  const loadedSounds = parseSoundSet(serializeSoundSet(sounds));
  loadedSounds.digital[0] += '!';
  const soundBytes = serializeSoundSet(loadedSounds);
  expect(soundBytes.subarray(30 * 36 * 2, 30 * 36 * 2 + 3)).toEqual(Uint8Array.of(0x82, 0x21, 0));
  expect(parseSoundSet(soundBytes).digital[0]).toBe(raw + '!');

  const scores = parseHighScores(serializeHighScores([{ score: 100, name: raw }]));
  scores[0].name += '!';
  const scoreBytes = serializeHighScores(scores);
  expect(scoreBytes.subarray(4, 7)).toEqual(Uint8Array.of(0x82, 0x21, 0));
  expect(parseHighScores(scoreBytes)[0]).toEqual({ score: 100, name: raw + '!' });
});

it('preserves CP437 descriptions and filenames when converting pre-3.00 scenes', () => {
  const bytes = new Uint8Array(330);
  bytes[0] = 1;
  bytes[6] = 0x82; // desc[15]
  bytes[21] = 0x82; // fnames[0][10]
  const loaded = parseGame(bytes);
  loaded.scenes[0].desc += '!';
  const saved = serializeGame(loaded);
  expect(saved.subarray(256 + 6 + 23, 256 + 6 + 26)).toEqual(Uint8Array.of(0x82, 0x21, 0));
  expect(parseGame(saved).scenes[0].files[2]).toBe('\x82.bkd');
});

it('preserves CP437 filenames through text-based graphic formats', () => {
  const name = toCp437('é.gif');
  const backdrop = { x: 10, y: 20, gif: name };
  expect(parseBackdrop(serializeBackdrop(backdrop))).toEqual(backdrop);
  const slides = [{ name, pause: 3 }];
  expect(parseSlideList(serializeSlideList(slides))).toEqual(slides);
});
