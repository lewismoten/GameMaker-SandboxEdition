// The DOS export writes the project's DOS player customizations into its XFERPLAY.EXE copy and
// says so in its README, keeping the notices; with none it ships the CD's file untouched. Renamed
// extensions rename the game's files and the names inside them, which an import undoes.
import { readFileSync, readdirSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { exportDos } from './exportDos';
import { GameFiles } from '../project/files';
import { readZip } from '@lewismoten/gamemaker-sandbox-archives/zip';
import { md5Hex } from '@lewismoten/gamemaker-sandbox-archives/player/md5';
import { STOCK_PLAYER_MD5 } from '@lewismoten/gamemaker-sandbox-archives/player/applyPatches';
import { ACORD_EXTENSIONS, EXT_KINDS, extId } from '@lewismoten/gamemaker-sandbox-engine/player/fileExtensions';
import { adoptPlayer } from '@lewismoten/gamemaker-sandbox-archives/project/importPlayer';
import { GameReader, scanImport, type ScanFile } from '@lewismoten/gamemaker-sandbox-archives/scan';
import { parseGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { parseSlideList } from '@lewismoten/gamemaker-sandbox-engine/formats/graphicScripts';

const exe = new Uint8Array(readFileSync(new URL('../../../cd/gm/xferplay.exe', import.meta.url)));
const gam = new Uint8Array(readFileSync(new URL('../../../cd/gameware/peach/peach.gam', import.meta.url)));

async function exported(player?: Record<string, unknown>) {
  vi.stubGlobal('fetch', async (url: string) => new Response(url.endsWith('xferplay.exe') ? exe.slice() : new Uint8Array([1])));
  const { zip } = await exportDos(new GameFiles([['nebula.gam', gam]]), {
    title: 'Nebula',
    gam: 'nebula.gam',
    appBase: 'http://localhost/',
    player: player as never,
  });
  const entries = await readZip(zip);
  const get = (n: string) => entries.find((e) => e.name === n)!.data;
  return { exe: get('NEBULA.EXE'), readme: new TextDecoder().decode(get('README.TXT')) };
}

describe('exportDos and the DOS player', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('builds reproducibly from supplied runtime bytes without network requests', async () => {
    const fetch = vi.fn(() => {
      throw new Error('No network during a catalog build');
    });
    vi.stubGlobal('fetch', fetch);
    const files = new GameFiles([['nebula.gam', gam]]);
    const options = {
      title: 'Nebula',
      gam: 'nebula.gam',
      date: new Date(2000, 0, 1),
      runtime: { player: exe, driver: Uint8Array.of(1), help: Uint8Array.of(2) },
    };
    const first = await exportDos(files, options);
    expect((await exportDos(files, options)).zip).toEqual(first.zip);
    const entries = await readZip(first.zip);
    expect(entries.find((e) => e.name === 'NEBULA.EXE')!.data).toEqual(exe);
    expect(entries.find((e) => e.name === 'CONFIG.HLP')!.data).toEqual(Uint8Array.of(2));
    expect(entries.find((e) => e.name === 'NEBULA.GAM')!.data).toEqual(gam);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('writes its read-me fresh when its own earlier download is imported and exported again', async () => {
    const options = { title: 'Nebula', gam: 'nebula.gam', date: new Date(2000, 0, 1), runtime: { player: exe, driver: Uint8Array.of(1) } };
    let files = new GameFiles([['nebula.gam', gam]]);
    const first = (await readZip((await exportDos(files, options)).zip)).map((e) => e.name);
    for (let round = 0; round < 3; round++) {
      const { zip } = await exportDos(files, options);
      const given: ScanFile[] = [{ path: 'nebula.zip', size: zip.length, read: () => Promise.resolve(zip) }];
      const read = await new GameReader(given).read((await scanImport(given)).games[0]);
      adoptPlayer(read.files, read.players);
      files = read.files;
      // the import keeps the read-me as one of the game's files; the next export does not add a PLAYER.TXT beside it
      expect((await readZip((await exportDos(files, options)).zip)).map((e) => e.name)).toEqual(first);
    }
    // an author's own README.TXT stays, with the player's read-me beside it; with PLAYER.TXT taken too, it says so
    const own = new GameFiles([
      ['nebula.gam', gam],
      ['readme.txt', Uint8Array.of(65)],
    ]);
    expect((await readZip((await exportDos(own, options)).zip)).map((e) => e.name)).toContain('PLAYER.TXT');
    own.set('player.txt', Uint8Array.of(66));
    await expect(exportDos(own, options)).rejects.toThrow(/README.TXT and PLAYER.TXT/);
  });

  it('ships the CD’s player as it came when nothing is customized', async () => {
    const r = await exported();
    expect(md5Hex(r.exe)).toBe(STOCK_PLAYER_MD5);
    expect(r.readme).toContain('as it came on the Game-Maker CD');
  });

  it('patches it and lists the changes, keeping the notices', async () => {
    const r = await exported({ 'str.menu.play': 'Go', 'color.rgb.blue': [63, 63, 63], 'table.fkeys.F5': 'off' });
    expect(Buffer.from(r.exe.subarray(0x2575b, 0x25760)).toString('latin1')).toBe('Go  \0');
    expect(r.exe[0x16354]).toBe(63);
    expect(r.readme).toContain('customized');
    expect(r.readme).toContain('Main menu, Play: "Play" -> "Go"');
    expect(r.readme).toContain('Play, F5 saves: on -> off');
    for (const notice of ['MIT License', 'Borland', 'Creative']) expect(r.readme).toContain(notice);
  });
});

describe('exportDos with renamed extensions', () => {
  afterEach(() => vi.unstubAllGlobals());
  const dir = new URL('../../../cd/gameware/peach/', import.meta.url);
  const peach = () => new GameFiles(readdirSync(dir).map((n) => [n, new Uint8Array(readFileSync(new URL(n, dir)))]));
  async function exportPeach(player: Record<string, unknown>) {
    vi.stubGlobal('fetch', async (url: string) => new Response(url.endsWith('xferplay.exe') ? exe.slice() : new Uint8Array([1])));
    const { zip } = await exportDos(peach(), { title: 'Peach', gam: 'peach.gam', appBase: 'http://localhost/', player: player as never });
    return readZip(zip);
  }
  const added = /^(PEACH\.EXE|SNDBLAST\.DRV|CONFIG\.(BAT|HLP)|README\.TXT)$/;
  const every = Object.fromEntries(EXT_KINDS.map((k, i) => [extId(k.ext), `q${String.fromCharCode(97 + i)}_`]));

  it('changes nothing when every kind keeps its own extension', async () => {
    const own = Object.fromEntries(EXT_KINDS.map((k) => [extId(k.ext), k.ext]));
    const [a, b] = [await exportPeach({}), await exportPeach(own)];
    expect(b.map((e) => [e.name, md5Hex(e.data)])).toEqual(a.map((e) => [e.name, md5Hex(e.data)]));
  });

  it('renames the files, the names inside them and the player, as Acord did', async () => {
    const entries = await exportPeach(Object.fromEntries(Object.entries(ACORD_EXTENSIONS).map(([e, v]) => [extId(e), v])));
    const names = entries.map((e) => e.name);
    expect(names).toContain('PEACH.Z0G');
    expect(names).toContain('FANGDUCK.Z0B');
    expect(names).toContain('DEMO.Z0R');
    expect(names).toContain('CHOIR01.VOC'); // kept, as Acord kept .voc
    expect(names.some((n) => /\.(GAM|GIF|MAP|PAL|BKD|CMF)$/.test(n))).toBe(false);
    const get = (n: string) => entries.find((e) => e.name === n)!.data;
    const game = parseGame(get('PEACH.Z0G'));
    for (const s of game.scenes) for (const f of s.files) if (f) expect(f.toLowerCase(), f).toMatch(/\.(z0.|lst)$/);
    expect(game.scenes[0].files[2].toUpperCase()).toBe('MENU.Z0N');
    expect(names).toContain('MENU.Z0N');
    for (const e of parseSlideList(get('INSTRUCT.LST'))) expect(names, e.name).toContain(e.name.toUpperCase());
    const readme = new TextDecoder().decode(get('README.TXT'));
    expect(readme).toContain('plays PEACH.Z0G');
    expect(readme).toContain('.map -> .z0b');
    expect(readme).toContain('Files, Pictures: .gif -> .z0n');
  });

  it('comes back as the same files and choices through the import', async () => {
    const entries = await exportPeach(every);
    const files = new GameFiles(entries.filter((e) => !added.test(e.name)).map((e) => [e.name, e.data]));
    const r = adoptPlayer(files, [{ name: 'PEACH.EXE', bytes: entries.find((e) => e.name === 'PEACH.EXE')!.data }])!;
    expect(r.patches).toEqual(every);
    expect(r.message).toMatch(/Files tab keeps their extensions/);
    // the plain export's files (with the CD's ISO names, such as 1_1.gif, given back as 1-1.gif)
    const before = new GameFiles((await exportPeach({})).filter((e) => !added.test(e.name)).map((e) => [e.name, e.data]));
    expect(files.names().sort()).toEqual(before.names().sort());
    for (const n of before.names()) expect(md5Hex(files.get(n)!), n).toBe(md5Hex(before.get(n)!));
  });
});
