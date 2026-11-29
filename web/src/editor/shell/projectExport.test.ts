// The home page's Download chooser for a stored game: its remembered choices (the previews box, the
// Pocket uid) change only the companion and never put back files another tab saved meanwhile.
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { newGame, serializeGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { chooseDownload, type DownloadGame } from './download';
import { GameFiles } from '../../project/files';
import { loadRecord, saveProject } from '../../project/storage';
import { fakeProjectDb, type ProjectRow } from '../../../test/fakeProjectDb';
import { projectDownloadItem } from './projectExport';

vi.mock('./download', () => ({ chooseDownload: vi.fn() }));
vi.mock('./downloadButton', () => ({ downloadButton: vi.fn() }));
vi.mock('./homeOrigin', () => ({ isImported: () => false }));
vi.mock('../core/ui', () => ({ toast: vi.fn(), h: (_tag: string, attrs: Record<string, unknown>) => attrs }));

const ID = 'mine';
const files = (map: number) => ({ 'game.gam': serializeGame(newGame('Mine')), 'level.map': Uint8Array.of(map) });

async function openChooser(): Promise<DownloadGame> {
  await saveProject(ID, 'Mine', 'game.gam', new GameFiles(Object.entries(files(1))));
  const opened = new Promise<DownloadGame>((resolve) => vi.mocked(chooseDownload).mockImplementationOnce(async (game) => resolve(game)));
  (projectDownloadItem(ID) as unknown as { onclick: () => void }).onclick();
  const game = await opened;
  // another tab saves an edit while the chooser is open
  await saveProject(ID, 'Mine', 'game.gam', new GameFiles(Object.entries(files(9))));
  return game;
}

const rows = new Map<string, ProjectRow>();
beforeAll(() => vi.stubGlobal('indexedDB', fakeProjectDb(rows)));
beforeEach(() => rows.clear());
afterAll(() => vi.unstubAllGlobals());

it('keeps the files another tab saved when the previews box is changed (Q455)', async () => {
  const game = await openChooser();
  game.setPreviews!(false);
  // The read is queued behind the companion write in the serialized database.
  const rec = await loadRecord(ID);
  expect(rec?.companion?.exportPreviews).toBe(false);
  expect([...rec!.files['level.map']]).toEqual([9]);
  expect(rows.size).toBe(1);
});

it('keeps the files another tab saved when the Pocket uid is stored (Q455)', async () => {
  const game = await openChooser();
  const { uid } = await game.pocketContext!();
  const rec = await loadRecord(ID);
  expect(rec?.companion?.pocketUid).toBe(uid);
  expect([...rec!.files['level.map']]).toEqual([9]);
});
