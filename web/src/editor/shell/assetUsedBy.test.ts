import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { Project } from '../core/project';
import { GameFiles } from '../../project/files';
import { fileUses } from '../core/uses';
import { assetGames } from './gameProject';
import { newGame, serializeGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { describe, expect, it, vi } from 'vitest';
import { categorySceneCounter, scenesUsing, usedByShort, usedByText } from './assetUsedBy';

describe('Overview used-by line', () => {
  const uses: Record<string, { scene: number }[]> = {
    'a.bbl': [{ scene: 0 }, { scene: 1 }],
    'b.bbl': [{ scene: 1 }, { scene: 2 }, { scene: 2 }],
    'c.bbl': [],
  };
  const usesOf = (f: string) => uses[f] ?? [];
  it('counts each scene once across a category', () => {
    expect(scenesUsing(['a.bbl', 'b.bbl', 'c.bbl'], usesOf)).toBe(3);
    expect(scenesUsing(['c.bbl'], usesOf)).toBe(0);
    expect(scenesUsing([], usesOf)).toBe(0);
  });
  it('words it, and stays silent for none', () => {
    expect(usedByText(1)).toBe('used by 1 scene');
    expect(usedByText(3)).toBe('used by 3 scenes');
    expect(usedByText(0)).toBe('');
    expect(usedByShort(1)).toBe('1 scene');
    expect(usedByShort(12)).toBe('12 scenes');
    expect(usedByShort(0)).toBe('');
  });
});

it('reads each scene slot once across Overview categories', () => {
  const game = newGame();
  const project = new Project('test', 'Overview', 'main.gam', new GameFiles([['main.gam', serializeGame(game)]]));
  let reads = 0;
  const slots = ['hero.gif', 'main.pal'];
  project.game().scenes[0].files = [...slots];
  for (const [index, file] of slots.entries()) {
    Object.defineProperty(project.game().scenes[0].files, index, {
      get() {
        reads++;
        return file;
      },
    });
  }
  const categoryScenesUsing = categorySceneCounter([project]);
  expect(categoryScenesUsing(['hero.gif', 'unused.gif'])).toBe(1);
  expect(categoryScenesUsing(['main.pal'])).toBe(1);
  expect(reads).toBe(slots.length);
});

it('resolves picture aliases within the directory that owns each scene', () => {
  const game = newGame();
  game.scenes[0].files[0] = 'a_j.gif';
  const files = new GameFiles([
    ['main.gam', serializeGame(game)],
    ['a_j.gif', new Uint8Array()],
  ]);
  const bothNames = files.copy();
  bothNames.set('a-j.gif', new Uint8Array());
  const a = new Project('a', 'Alias only', 'main.gam', files);
  const b = new Project('b', 'Both names', 'main.gam', bothNames);
  expect(categorySceneCounter([a])(['a-j.gif'])).toBe(1);
  expect(categorySceneCounter([b])(['a-j.gif'])).toBe(0);
  const count = categorySceneCounter([a, b]);
  expect(count(['a-j.gif'])).toBe(1);
  expect(count(['a_j.gif', 'a-j.gif'])).toBe(2);
});

it('resolves a shared picture once and visits each matching scene once across 16 GAMs', () => {
  const game = newGame();
  game.scenes[0].files[0] = 'a.gif';
  const bytes = serializeGame(game);
  const files = new GameFiles([['a.gif', new Uint8Array()]]);
  for (let i = 0; i < 16; i++) files.set(`g${i}.gam`, bytes);
  const project = new Project('test', 'Shared directory', 'g0.gam', files);
  const count = categorySceneCounter(assetGames(project));

  const resolve = vi.spyOn(files, 'resolve');
  const add = vi.spyOn(Set.prototype, 'add');
  let work;
  try {
    work = { scenes: count(['a.gif']), lookups: resolve.mock.calls.length, insertions: add.mock.calls.length };
  } finally {
    add.mockRestore();
    resolve.mockRestore();
  }
  expect(work.scenes).toBe(16);
  expect(work.lookups).toBe(1);
  expect(work.insertions).toBeLessThanOrEqual(16);
});

it('counts shared picture scenes separately in each GAM and links their actual owners', () => {
  const main = newGame('Main');
  const second = newGame('Second');
  main.scenes[0].files[0] = 'shared.gif';
  second.scenes[0].files[0] = 'SHARED.GIF';
  second.scenes[0].files[2] = 'shared.gif';
  second.scenes[1].files[0] = 'other.gif';
  const files = new GameFiles([
    ['main.gam', serializeGame(main)],
    ['second.gam', serializeGame(second)],
    ['shared.gif', new Uint8Array()],
    ['other.gif', new Uint8Array()],
  ]);
  const project = new Project('test', 'Two games', 'main.gam', files);
  const categoryScenesUsing = categorySceneCounter(assetGames(project));
  expect(categoryScenesUsing([])).toBe(0);
  expect(categoryScenesUsing(['unused.gif'])).toBe(0);
  expect(categoryScenesUsing(['other.gif'])).toBe(1);
  expect(categoryScenesUsing(['shared.gif', 'other.gif'])).toBe(3);
  expect(fileUses(project, 'shared.gif').map(({ file, scene }) => [file, scene])).toEqual([
    ['main.gam', 0],
    ['second.gam', 0],
    ['second.gam', 0],
  ]);
});

it('names each owning GAM in confirmations and header buttons for identical scene slots', async () => {
  const script = await build({
    stdin: {
      resolveDir: 'src/editor/shell',
      contents: `
        import { GameFiles } from '../../project/files';
        import { Project } from '../core/project';
        import { newGame, serializeGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
        import { deleteMessage, replaceMessage, usedByLine } from './usedBy';
        const game = newGame();
        game.scenes[0].desc = 'Start';
        game.scenes[0].files[0] = 'shared.gif';
        const bytes = serializeGame(game);
        const files = new GameFiles([['main.gam', bytes], ['second.gam', bytes], ['shared.gif', new Uint8Array()]]);
        const project = new Project('test', 'Two games', 'main.gam', files);
        document.body.append(usedByLine(project, 'shared.gif'));
        window.messages = [deleteMessage(project, 'shared.gif'), replaceMessage(project, 'shared.gif', 'copy.gif')];
      `,
    },
    loader: { '.css': 'empty' },
    bundle: true,
    format: 'esm',
    write: false,
  });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.addScriptTag({ type: 'module', content: script.outputFiles[0].text });
    const messages = await page.evaluate<string[]>('window.messages');
    for (const gam of ['main.gam', 'second.gam']) {
      const label = `${gam} · Start · title graphic`;
      for (const message of messages) expect(message).toContain(label);
      expect(await page.getByRole('button', { name: label, exact: true }).count()).toBe(1);
    }
  } finally {
    await browser.close();
  }
});

it('warns before a rename only about the references it leaves on the old name', async () => {
  const script = await build({
    stdin: {
      resolveDir: 'src/editor/shell',
      contents: `
        import { GameFiles } from '../../project/files';
        import { Project } from '../core/project';
        import { newGame, serializeGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
        import { serializeBackdrop } from '@lewismoten/gamemaker-sandbox-engine/formats/graphicScripts';
        import { renameMessage } from './usedBy';
        const game = newGame();
        game.scenes[0].desc = 'Start';
        game.scenes[0].files[0] = 'pic.gif';
        const snd = new Uint8Array(30 * 36 * 2 + 30 * 9);
        snd.set(new TextEncoder().encode('bell'), 30 * 36 * 2);
        const files = new GameFiles([
          ['main.gam', serializeGame(game)],
          ['second.gam', serializeGame(game)],
          ['pic.gif', new Uint8Array()],
          ['star.snd', snd],
          ['bell.voc', new Uint8Array()],
          ['lone.gif', new Uint8Array()],
          ['show.lst', new TextEncoder().encode('slide.gif 3')],
          ['back.bkd', serializeBackdrop({ x: 0, y: 0, gif: 'wall.gif' })],
          ['slide.gif', new Uint8Array()],
          ['wall.gif', new Uint8Array()],
        ]);
        const long = newGame();
        long.scenes[0].desc = 'x'.repeat(80);
        long.scenes[0].files[0] = 'pic.gif';
        const crowd = [['main.gam', serializeGame(newGame())], ['pic.gif', new Uint8Array()]];
        for (let i = 0; i < 8; i++) crowd.push(['g' + i + '.gam', serializeGame(long)]);
        const single = new Project('test', 'One game', 'main.gam', new GameFiles([['main.gam', serializeGame(game)], ['pic.gif', new Uint8Array()]]));
        const two = new Project('test', 'Two games', 'main.gam', files);
        window.messages = [
          renameMessage(single, 'pic.gif', 'art.gif'),
          renameMessage(two, 'pic.gif', 'art.gif'),
          renameMessage(two, 'bell.voc', 'chime.voc'),
          renameMessage(two, 'lone.gif', 'solo.gif'),
          renameMessage(two, 'slide.gif', 'next.gif'),
          renameMessage(two, 'wall.gif', 'brick.gif'),
          renameMessage(new Project('test', 'Crowd', 'main.gam', new GameFiles(crowd)), 'pic.gif', 'art.gif'),
        ];
      `,
    },
    loader: { '.css': 'empty' },
    bundle: true,
    format: 'esm',
    write: false,
  });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.addScriptTag({ type: 'module', content: script.outputFiles[0].text });
    const [single, otherGame, soundSet, unused, slideShow, backdrop, crowd] = await page.evaluate<string[]>('window.messages');
    expect(single).toBe('');
    expect(otherGame).toContain('second.gam · Start · title graphic');
    expect(otherGame).not.toContain('main.gam ·');
    // no scene names bell.voc, so the message must not promise the scenes follow
    expect(soundSet).toBe('Rename bell.voc to chime.voc? These still name bell.voc and will not find it: sound set star.snd.');
    expect(soundSet).not.toContain('scenes');
    // a scene does name pic.gif: the sentence is there
    expect(otherGame).toContain("This game's scenes will use the new name");
    expect(unused).toBe('');
    expect(slideShow).toBe('Rename slide.gif to next.gif? These still name slide.gif and will not find it: slide show show.lst.');
    expect(backdrop).toBe('Rename wall.gif to brick.gif? These still name wall.gif and will not find it: backdrop back.bkd.');
    // six listed, the rest counted, and each long scene description cut to 40 characters
    expect(crowd).toContain(' and 2 more.');
    expect(crowd.split('; ')).toHaveLength(6);
    for (const part of crowd.split('; ').slice(1)) expect(part.replace(/ and 2 more\.$/, '')).toMatch(/^.{1,40}$/);
    expect(crowd).toContain('…');
    expect(crowd).not.toContain('x'.repeat(40));
  } finally {
    await browser.close();
  }
});
