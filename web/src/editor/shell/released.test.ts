// Look inside offers Download exactly when the game's catalog card does (export/downloadable.ts).
import { describe, expect, it, vi } from 'vitest';
import type { CatalogEntry } from '../../project/files';
import type { Project } from '../core/project';
import { RSD_COMPANY } from '../../export/downloadable';
import { makeReadOnly } from '../core/readOnly';
import { isPlayOnlyProject, openReleased } from './released';

const catalog: CatalogEntry[] = [];

vi.mock('../core/ui', () => ({ h: () => ({ textContent: '' }), modal: vi.fn(), toast: vi.fn(), confirmDialog: vi.fn() }));
vi.mock('../core/project', () => ({ Project: { fromFiles: () => ({}) } }));
vi.mock('../core/readOnly', () => ({ isReadOnlyError: () => false, makeReadOnly: vi.fn(), restoreFiles: vi.fn() }));
vi.mock('../../project/files', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../project/files')>()),
  loadGameList: () => Promise.resolve(catalog),
  loadHostedGame: async () => new (await import('../../project/files')).GameFiles([]),
}));
vi.mock('./workspace', () => ({ Workspace: class {} }));
vi.mock('./homeCards', () => ({ copyCatalogGame: vi.fn(), showNotice: vi.fn() }));
vi.mock('./lessonButton', () => ({ lessonButton: vi.fn() }));
vi.mock('../../dosPlayer/catalogPatches', () => ({ catalogCompanionOf: () => Promise.resolve(undefined) }));
vi.mock('../editors/integrator/shippedBoards', () => ({ withShippedBoards: (c: unknown) => Promise.resolve(c) }));
vi.mock('../check/walk/keptWalk', () => ({ keepLookOnly: vi.fn() }));

const entry = (id: string, more: Partial<CatalogEntry>) => ({ id, title: id, gam: `${id}.gam`, ...more }) as CatalogEntry;

// the stubbed Workspace keeps no project, so take the one openReleased made read-only
async function lookProject(e: CatalogEntry): Promise<Project> {
  catalog.splice(0, catalog.length, e);
  vi.mocked(makeReadOnly).mockClear();
  await openReleased(e.id, { replaceChildren: () => undefined } as unknown as HTMLElement);
  return vi.mocked(makeReadOnly).mock.lastCall![0];
}

describe('isPlayOnlyProject', () => {
  it.each([
    ['another author’s gameware (A-J Games)', true, entry('zark', { kind: 'gameware', company: 'A-J Games' })],
    ['another author’s gameware (KD Software)', true, entry('warrior', { kind: 'gameware', company: 'KD Software' })],
    ['another author’s shareware', true, entry('ajquest', { kind: 'shareware', company: 'A-J Games' })],
    ['a Starter', true, entry('first', { kind: 'shareware', original: {}, series: 'starter' })],
    ['an RSD sample', false, entry('sample', { kind: 'gameware', company: RSD_COMPANY })],
    ['a Sandbox game', false, entry('teddy', { kind: 'shareware', original: {} })],
    ['a Bard of Bizarre game', false, entry('song', { kind: 'shareware', original: {}, series: 'bizarre' })],
  ])('%s: play-only=%s', async (_, playOnly, e) => {
    expect(isPlayOnlyProject(await lookProject(e))).toBe(playOnly);
  });

  it('is false for a project not opened to look inside', () => {
    expect(isPlayOnlyProject({} as Project)).toBe(false);
  });
});
