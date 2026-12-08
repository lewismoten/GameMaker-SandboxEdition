// File reference links and their folded phone disclosure.
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';

it('shows Used by 0 and keeps the game-editor link for an unused file', async () => {
  const script = await build({
    stdin: {
      resolveDir: 'src/editor/shell',
      contents: `
        import { GameFiles } from '../../project/files';
        import { fileRefs } from './refsFold';

        const files = new GameFiles([['unused.gif', new Uint8Array()]]);
        const project = { gam: 'test.gam', files, game: () => ({ scenes: [] }), usesOf: () => [], onExtrasChange: () => () => {} };
        document.body.append(fileRefs(project, 'unused.gif').el);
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
    const refs = page.locator('.file-refs');
    expect(await refs.locator('.refs-toggle').textContent()).toBe('Used by 0 ▸');
    expect(await refs.getByRole('button', { name: 'Game (integrator)', exact: true }).count()).toBe(1);
  } finally {
    await browser.close();
  }
});

it('links every scene-paired character and monster graphics file without guessing for unused assets', async () => {
  const script = await build({
    stdin: {
      resolveDir: 'src/editor/shell',
      contents: `
        import { GameFiles } from '../../project/files';
        import { Project } from '../core/project';
        import { newGame, emptyScene, serializeGame, ADVTYPE } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
        import { fileDependenciesLine } from './usedBy';
        const game = newGame('Test');
        for (const [chr, cbl, mon, mbl] of [
          ['HERO.CHR', 'HERO.CBL', 'FOES.MON', 'FOES.MBL'],
          ['hero.chr', 'other.cbl', 'foes.mon', 'other.mbl'],
          ['hero.chr', 'hero.cbl', 'foes.mon', 'missing.mbl'],
        ]) {
          const scene = emptyScene(ADVTYPE);
          scene.files[5] = chr; scene.files[6] = cbl;
          scene.files[3] = mon; scene.files[4] = mbl;
          game.scenes.push(scene);
        }
        const files = new GameFiles([
          ['test.gam', serializeGame(game)],
          ...['hero.chr', 'hero.cbl', 'other.cbl', 'foes.mon', 'foes.mbl', 'other.mbl', 'unused.chr', 'unused.mon']
            .map(name => [name, new Uint8Array(1)]),
        ]);
        const project = new Project('dependency-test', 'Test', 'test.gam', files);
        for (const file of ['HERO.CHR', 'FOES.MON', 'unused.chr', 'unused.mon']) {
          const row = fileDependenciesLine(project, file);
          if (row) { row.id = file.toLowerCase(); document.body.append(row); }
        }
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
    expect(await page.locator('.uses').allTextContents()).toEqual(['Uses character blocks: hero.cbl, other.cbl.', 'Uses monster blocks: foes.mbl, other.mbl.']);
    await page.getByRole('button', { name: 'other.cbl', exact: true }).click();
    expect(await page.evaluate(() => location.hash)).toContain('other.cbl');
    expect(await page.locator('.uses button').count()).toBe(4);
  } finally {
    await browser.close();
  }
});

it('updates the open animation disclosure when Scene Maker saves its first picture source', async () => {
  const script = await build({
    stdin: {
      resolveDir: 'src/editor/shell',
      contents: `
        import { newGame, serializeGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
        import { GameFiles } from '../../project/files';
        import { Project } from '../core/project';
        import { emptyScene, SCENE_SECTION } from '../editors/animation/scene/sceneModel';
        import { sceneEditor } from '../editors/animation/scene/sceneEditor';
        import { fileRefs } from './refsFold';

        const files = new GameFiles([
          ['test.gam', serializeGame(newGame('Test'))],
          ['clip.fli', new Uint8Array()],
          ['back.gif', Uint8Array.from(atob('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=='), c => c.charCodeAt(0))],
        ]);
        const project = new Project('scene-test', 'Test', 'test.gam', files);
        project.setExtras('clip.fli', SCENE_SECTION, emptyScene());
        const host = document.createElement('div');
        document.body.append(fileRefs(project, 'clip.fli').el, host);
        sceneEditor(host, project, 'clip.fli');
      `,
    },
    loader: { '.css': 'empty' },
    bundle: true,
    format: 'esm',
    write: false,
  });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.route('http://localhost/', (route) => route.fulfill({ contentType: 'text/html', body: '<body></body>' }));
    await page.goto('http://localhost/');
    await page.addScriptTag({ type: 'module', content: script.outputFiles[0].text });
    const toggle = page.locator('.refs-toggle');
    expect(await toggle.textContent()).toBe('Used by 0 ▸');
    await page.getByTitle(/^Background 1:/).click();
    await page.getByLabel(/^Shows/).selectOption('picture');
    expect(await toggle.textContent()).toBe('Used by 0 · Uses 1 ▸');
    await toggle.click();
    expect(await page.locator('.uses button').textContent()).toBe('back.gif');
    await page.getByLabel(/^Shows/).selectOption('color');
    expect(await toggle.textContent()).toBe('Used by 0 ▾');
    expect(await page.locator('.uses').count()).toBe(0);
  } finally {
    await browser.close();
  }
});

it('caps a source-rich animation on a phone and keeps every source keyboard accessible', async () => {
  const script = await build({
    stdin: {
      resolveDir: 'src/editor/shell',
      contents: `
        import { newGame, serializeGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
        import { GameFiles } from '../../project/files';
        import { Project } from '../core/project';
        import { fileRefs } from './refsFold';

        const files = new GameFiles([['test.gam', serializeGame(newGame('Test'))], ['clip.fli', new Uint8Array()]]);
        const project = new Project('sources-test', 'Test', 'test.gam', files);
        const items = Array.from({ length: 160 }, (_, i) => {
          const bbl = 'b' + i + '.bbl';
          files.set(bbl, new Uint8Array());
          return { kind: 'block', bbl, block: 0 };
        });
        project.setExtras('clip.fli', 'scene', { tracks: [{ items }] });
        document.body.append(fileRefs(project, 'clip.fli').el);
      `,
    },
    bundle: true,
    format: 'esm',
    write: false,
    loader: { '.css': 'empty' },
  });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 640 } });
    await page.addScriptTag({ type: 'module', content: script.outputFiles[0].text });
    await page.getByRole('button', { name: 'Used by 0 · Uses 160 ▸' }).press('Enter');
    const buttons = page.locator('.uses button');
    expect(await buttons.allTextContents()).toEqual(['b0.bbl', 'b1.bbl', 'b2.bbl', '157 more']);
    await buttons.last().press('Enter');
    expect(await buttons.allTextContents()).toEqual(Array.from({ length: 160 }, (_, i) => `b${i}.bbl`));
    expect(await page.locator(':focus').textContent()).toBe('b3.bbl');
  } finally {
    await browser.close();
  }
});

it('groups the Uses line under what each file is, and points an unused file at the integrator by name', async () => {
  const script = await build({
    stdin: {
      resolveDir: 'src/editor/shell',
      contents: `
        import { newGame, serializeGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
        import { GameFiles } from '../../project/files';
        import { Project } from '../core/project';
        import { usedByLine, fileDependenciesLine } from './usedBy';

        const files = new GameFiles([
          ['test.gam', serializeGame(newGame('Test'))],
          ['clip.fli', new Uint8Array()],
          ['foes.mon', new Uint8Array()],
          ['foes.mbl', new Uint8Array()],
          ['town.bbl', new Uint8Array()],
          ['hero.chr', new Uint8Array()],
          ['hero.cbl', new Uint8Array()],
        ]);
        const project = new Project('kinds-test', 'Test', 'test.gam', files);
        const items = [
          { kind: 'actor', source: { type: 'mon', mon: 'foes.mon', mbl: 'foes.mbl', index: 0 } },
          { kind: 'block', bbl: 'town.bbl', block: 0 },
          { kind: 'actor', source: { type: 'chr', chr: 'hero.chr', cbl: 'hero.cbl', seq: -1 } },
        ];
        project.setExtras('clip.fli', 'scene', { tracks: [{ items }] });
        document.body.append(fileDependenciesLine(project, 'clip.fli'), usedByLine(project, 'clip.fli'));
      `,
    },
    bundle: true,
    format: 'esm',
    write: false,
    loader: { '.css': 'empty' },
  });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.addScriptTag({ type: 'module', content: script.outputFiles[0].text });
    await page.getByRole('button', { name: '2 more' }).click();
    expect(await page.locator('.uses').textContent()).toBe(
      'Uses background blocks: town.bbl; characters: hero.chr; character blocks: hero.cbl; monsters: foes.mon; monster blocks: foes.mbl.',
    );
    expect(await page.locator('.used-by:not(.uses)').textContent()).toBe('No known references. Scenes choose their files in the Game (integrator).');
  } finally {
    await browser.close();
  }
});

it('lists a name a sound set or slide show still uses but the project lacks as missing, first and unlinked', async () => {
  const script = await build({
    stdin: {
      resolveDir: 'src/editor/shell',
      contents: `
        import { newGame, serializeGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
        import { newSoundSet, serializeSoundSet } from '@lewismoten/gamemaker-sandbox-engine/formats/sound';
        import { GameFiles } from '../../project/files';
        import { Project } from '../core/project';
        import { fileDependenciesLine } from './usedBy';
        const snd = newSoundSet();
        snd.digital[0] = 'bell';
        snd.digital[1] = 'dead';
        const files = new GameFiles([
          ['test.gam', serializeGame(newGame('Test'))],
          ['star.snd', serializeSoundSet(snd)],
          ['dead.voc', new Uint8Array(1)],
          ['show.lst', new TextEncoder().encode('here.gif 5\\r\\ngone.gif\\r\\n')],
          ['here.gif', new Uint8Array(1)],
        ]);
        const project = new Project('missing-test', 'Test', 'test.gam', files);
        for (const file of ['star.snd', 'show.lst']) {
          const row = fileDependenciesLine(project, file);
          if (row) { row.id = file.replace('.', '-'); document.body.append(row); }
        }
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
    const snd = page.locator('#star-snd');
    expect(await snd.textContent()).toMatch(/^Uses missing: bell\.voc; .+: dead\.voc\.$/);
    expect(await snd.getAttribute('data-count')).toBe('2');
    expect(await snd.locator('button').allTextContents()).toEqual(['dead.voc']);
    expect(await snd.locator('.uses-missing').allTextContents()).toEqual(['bell.voc']);
    const lst = page.locator('#show-lst');
    expect(await lst.textContent()).toMatch(/^Uses missing: gone\.gif; .+: here\.gif\.$/);
    expect(await lst.locator('button').allTextContents()).toEqual(['here.gif']);
  } finally {
    await browser.close();
  }
});
