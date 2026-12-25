// Open the Sample CD with a separate home project and check what the browser actually stores.
import { resolve } from 'node:path';
import type { Page } from 'playwright-core';
import { expect, it, vi } from 'vitest';
import { editorBrowser } from '../../test/editorBrowser';

// The shared fixture opens Vite and Chromium and loads a real Sample disk for each case.
vi.setConfig({ testTimeout: 30_000 });

const test = it.extend<{ page: Page }>({
  page: async ({ task: _task }, use) => {
    const { page, close } = await editorBrowser();
    try {
      for (const [game, ext] of [
        ['sample', 'gam'],
        ['sample', 'pal'],
        ['tutor', 'gam'],
      ]) {
        await page.route(`**/fixture/${game}.${ext}`, (route) => route.fulfill({ path: resolve('../cd/gameware', game, `${game}.${ext}`) }));
      }
      await page.route('**/games/catalog.json', (route) => route.fulfill({ json: [] }));
      await page.evaluate(`(async () => {
        const { GameFiles } = await import('/src/project/files.ts');
        const { saveProject, loadProject, listProjects } = await import('/src/project/storage.ts');
        const { rememberOrigin } = await import('/src/editor/shell/homeOrigin.ts');
        const { ComputerFolders } = await import('/src/retro/computer/folders.ts');
        const { hardDiskGames } = await import('/src/retro/dos/hardDisk.ts');
        const { TextScreen } = await import('/src/retro/text/textScreen.ts');
        const read = async (name) => new Uint8Array(await (await fetch('/fixture/' + name)).arrayBuffer());
        const disk = new GameFiles([['sample.gam', await read('sample.gam')], ['sample.pal', await read('sample.pal')]]);
        const home = disk.copy();
        const palette = home.get('sample.pal').slice();
        palette[1] = 53;
        home.set('sample.pal', palette);
        await saveProject('home', 'My edited Sample', 'sample.gam', home);
        rememberOrigin('home', 'sample');
        const cd = {id:'sample', kind:'gameware', title:'Sample', gam:'sample.gam'};
        window.pc = Object.assign(Object.create(ComputerFolders.prototype), {
          cdIn: true, opts: {}, catalog: async () => [cd], catalogFiles: async () => new Map(disk.entries()),
          hdGames: () => hardDiskGames([cd], ['SAMPLE']), workDir: () => ({drive:'D', parts:['GM','SAMPLE']}),
          screen: new TextScreen(document.createElement('canvas')), keys: {next: async () => ({key:'O'})},
          busy: true, inGameMaker: true, stopGame: async () => false, stopProgram: async () => true,
        });
        Object.assign(window, { disk, cd, read, GameFiles, loadProject, listProjects });
      })()`);
      await use(page);
    } finally {
      await close();
    }
  },
});

test.for([false, true])('saves the designer palette when leaving Sample (already holding CD bytes %s)', async (stale, { page }) => {
  await page.evaluate(`(async () => {
    const { WorkArea } = await import('/src/retro/dos/workArea.ts');
    const { leaveProgram } = await import('/src/retro/leaveProgram.ts');
    const work = new WorkArea(pc);
    work.curfile = 'sample.pal';
    const palette = (${stale ? "disk.get('sample.pal')" : "await work.read('sample.pal')"}).slice();
    palette[2] = 37;
    pc.designer = {work, saved:false, title:'Palette Designer', contents:() => [{ext:'pal', bytes:palette}]};
    window.leaving = leaveProgram(pc, { readOnlyA:false, say() {} });
  })()`);
  const dialog = page.getByRole('dialog', { name: 'Save your changes first?' });
  const prompt = await dialog.innerText();
  expect(prompt).toContain('Game-Maker will close first, so the PC can play a game or change disks.');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  expect(await page.evaluate('window.leaving')).toBe(true);
  const stored = await page.evaluate<Record<string, number[]>>(`(async () => {
    const rows = await listProjects();
    return Object.fromEntries(await Promise.all(rows.map(async ({id}) => {
      const { files } = await loadProject(id);
      return [id, Array.from(files.get('sample.pal').slice(0, 3))];
    })));
  })()`);
  expect(stored.home).toEqual(stale ? [0, 53, 0] : [0, 53, 37]);
  expect(Object.values(stored)).toHaveLength(stale ? 2 : 1);
  if (stale) expect(Object.values(stored)).toContainEqual([0, 0, 37]);
  expect(await page.evaluate("pc.designer.work.read('sample.pal').then(b => Array.from(b.slice(0, 3)))")).toEqual(stale ? [0, 0, 37] : [0, 53, 37]);
  expect(prompt).toContain(stale ? 'new copy' : 'My edited Sample');
});

test.for(['sample.pal', ''])('keeps keyboard focus in the save prompt (current file %j)', async (curfile, { page }) => {
  await page.evaluate(`(async () => {
    const { askSaveFirst } = await import('/src/retro/saveFirst.ts');
    const { WorkArea } = await import('/src/retro/dos/workArea.ts');
    const work = new WorkArea(pc);
    work.curfile = ${JSON.stringify(curfile)};
    const opener = document.body.appendChild(document.createElement('button'));
    opener.textContent = 'Change disk';
    opener.focus();
    window.pageKeys = [];
    document.addEventListener('keydown', e => pageKeys.push(e.key), true);
    window.answer = askSaveFirst({ work, title: 'Palette Designer', saved: false, contents: () => [{ ext: 'pal' }] });
  })()`);
  const dialog = page.getByRole('dialog', { name: 'Save your changes first?' });
  const controls = [
    dialog.getByRole('button', { name: 'Save', exact: true }),
    dialog.getByRole('button', { name: 'Don’t save' }),
    dialog.getByRole('button', { name: 'Keep designing' }),
  ];
  if (!curfile) controls.unshift(dialog.getByRole('textbox', { name: 'File name' }));
  const focused = (el: Element) => el === document.activeElement;
  expect(await controls[0].evaluate(focused)).toBe(true);
  for (const key of ['Tab', 'Shift+Tab']) {
    const order = key === 'Tab' ? [...controls.slice(1), controls[0]] : [...controls].reverse();
    for (const control of [...order, ...order]) {
      await page.keyboard.press(key);
      expect(await control.evaluate(focused), `${key} should focus ${control.toString()}`).toBe(true);
    }
  }
  const opener = page.getByText('Change disk', { exact: true });
  await opener.focus();
  expect(await controls[0].evaluate(focused)).toBe(true);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Escape');
  expect(await page.evaluate('window.answer')).toBeNull();
  expect(await dialog.count()).toBe(0);
  expect(await opener.evaluate(focused)).toBe(true);
  expect(await page.evaluate('window.pageKeys')).toEqual([]);
  await page.keyboard.press('ArrowDown');
  expect(await page.evaluate('window.pageKeys')).toEqual(['ArrowDown']);
});

test.for([false, true])('opens verified Sample after receiving Tutor as sample.gam (legacy receipt %s)', async (legacy, { page }) => {
  await page.evaluate(`(async () => {
    const { keepGame } = await import('/src/linkIn/keep.ts');
    const { modernDiskProject } = await import('/src/desk/desk.ts');
    const files = new GameFiles([['sample.gam', await read('tutor.gam')]]);
    const id = await keepGame({title:'Unrelated import', gam:'sample.gam', files}, location.origin, 'edit');
    if (${legacy}) {
      const { takeNote } = await import('/src/imported/gameNotes.ts');
      takeNote(id); // A link-in copy kept before fingerprints were recorded.
    }
    window.choice = modernDiskProject({title:cd.title, catalog:cd, gam:cd.gam, load: async () => disk});
  })()`);
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Open', exact: true }).first().waitFor();
  const names = await dialog.locator('.copies-name b').allTextContents();
  await page.keyboard.press('Enter');
  expect(await page.evaluate('window.choice')).toBe('home');
  expect(names).toEqual(['My edited Sample']);
  expect(
    await page.evaluate(`(async () => {
    pc.quiet = true;
    return (await pc.editableGameIn('D', ['GM', 'SAMPLE'])).id;
  })()`),
  ).toBe('home');
});

test('loads a picked palette from the chosen project and keeps reading its files', async ({ page }) => {
  const colors = await page.evaluate(`(async () => {
    const { WorkArea } = await import('/src/retro/dos/workArea.ts');
    const work = new WorkArea(pc);
    pc.fs = { listDir: async () => [{name:'SAMPLE.PAL', dir:false}] };
    const keys = ['Enter', 'O'];
    pc.keys.next = async () => ({key:keys.shift() ?? 'Escape'});
    const picked = await work.load('Choose a palette:', 'pal');
    return [picked[1], (await work.read('sample.pal'))[1]];
  })()`);
  expect(colors).toEqual([53, 53]);
});
