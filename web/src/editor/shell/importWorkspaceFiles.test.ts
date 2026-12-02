// Workspace imports preserve a dirty project until the author accepts the whole batch.
import { afterEach, expect, it, vi } from 'vitest';
import { FakeDoc } from '../../../test/fakeDom';
import { emptyCompanion, serializeCompanion } from '../../project/companion';
import { GameFiles } from '../../project/files';
import { Project } from '../core/project';
import { importWorkspaceFiles } from './importWorkspaceFiles';
import { newGame, serializeGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';

vi.mock('../../achievements', () => ({ editedFile: vi.fn() }));
vi.mock('../../project/storage', () => ({ saveProject: vi.fn() }));

function fixture() {
  vi.useFakeTimers();
  const doc = new FakeDoc();
  vi.stubGlobal('document', doc);
  const project = new Project(
    'id',
    'Test',
    'game.gam',
    new GameFiles([
      ['game.gam', serializeGame(newGame())],
      ['a.map', Uint8Array.of(1)],
    ]),
  );
  const files = new GameFiles([
    ['a.map', Uint8Array.of(2)],
    ['b.map', Uint8Array.of(3)],
  ]);
  return { doc, project, files };
}

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it.each(['Cancel', 'Import'])('offers %s before changing any project file', async (choice) => {
  const { doc, project, files } = fixture();
  project.files.set('a.map', Uint8Array.of(4));
  project.setExtras('a.map', 'wrap', false);
  files.set('game.gmx', serializeCompanion({ ...emptyCompanion(), files: { 'a.map': { wrap: true } } }));
  const result = importWorkspaceFiles(project, files);
  const dialog = doc.body.children.find((el) => el.tag === 'dialog' && el.open)!;
  expect(dialog.children[1].children[0].textContent).toBe('Importing will replace your current unsaved changes.');
  expect(project.files.has('b.map')).toBe(false);
  dialog.children[2].children.find((button) => button.children[0].textContent === choice)!.fire('click');
  expect(await result).toBe(choice === 'Import');
  expect(project.files.get('a.map')).toEqual(Uint8Array.of(choice === 'Import' ? 2 : 4));
  expect(project.files.has('b.map')).toBe(choice === 'Import');
  expect(project.extras('a.map', 'wrap', false)).toBe(choice === 'Import');
});

it('imports immediately after edits have been saved', async () => {
  const { doc, project, files } = fixture();
  project.files.set('a.map', Uint8Array.of(4));
  await project.saveNow();
  expect(await importWorkspaceFiles(project, files)).toBe(true);
  expect(doc.body.children).toHaveLength(0);
  expect(project.files.get('a.map')).toEqual(Uint8Array.of(2));
});

it.each(['Cancel', 'Replace'])('names the scenes that use a file an import replaces, then %s', async (choice) => {
  const { doc, project, files } = fixture();
  const game = project.game();
  game.scenes[2] = { ...game.scenes[0], desc: 'Cave', files: game.scenes[0].files.map((_, i) => (i === 1 ? 'a.map' : '')) };
  game.scenes[0].files[1] = 'a.map';
  project.saveGame(game);
  await project.saveNow();
  const result = importWorkspaceFiles(project, files);
  const dialog = doc.body.children.find((el) => el.tag === 'dialog' && el.open)!;
  expect(dialog).toBeDefined();
  const list = dialog.children[2];
  expect(list.tag).toBe('ul');
  const text = list.children.map((li) => li.children[0].textContent).join(' ');
  expect(text).toContain('A.MAP');
  expect(text).toContain('Cave');
  expect(text).toContain('all 2 places');
  expect(project.files.has('b.map')).toBe(false);
  dialog.children[3].children.find((button) => button.children[0].textContent === choice)!.fire('click');
  expect(await result).toBe(choice === 'Replace');
  expect(project.files.get('a.map')).toEqual(Uint8Array.of(choice === 'Replace' ? 2 : 1));
  expect(project.files.has('b.map')).toBe(choice === 'Replace');
});
