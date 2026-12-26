// Cancel during a ZIP member read, both while finding a game and after preview cached its directory.
import { expect, it, vi } from 'vitest';
import { GameReader, scanImport } from '@lewismoten/gamemaker-sandbox-archives/scan';
import { createZip } from '@lewismoten/gamemaker-sandbox-archives/zip';
import { newGame, serializeGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';

it.each(['scan', 'read'] as const)('stops copying the active ZIP member during %s', async (phase) => {
  const content = new Uint8Array(3 << 20);
  const bytes = await createZip([
    { name: 'game.gam', data: serializeGame(newGame('Example')), store: true },
    { name: 'large.gif', data: content, store: true },
  ]);
  const given = [{ path: 'game.zip', size: bytes.length, read: async () => bytes }];
  const reader = new GameReader(given);
  const [game] = (await scanImport(given)).games;
  await reader.file(game, 'game.gam');

  const abort = new AbortController();
  // eslint-disable-next-line @typescript-eslint/unbound-method -- the spy forwards its receiver to the native set below.
  const set = Uint8Array.prototype.set;
  let copied = 0;
  const spy = vi.spyOn(Uint8Array.prototype, 'set').mockImplementation(function (this: Uint8Array, src, offset) {
    set.call(this, src, offset);
    if (this.length === content.length) {
      copied += src.length;
      abort.abort();
    }
  });
  try {
    const pending = phase === 'scan' ? scanImport(given, { signal: abort.signal }) : reader.read(game, undefined, abort.signal);
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(copied).toBeGreaterThan(0);
    expect(copied).toBeLessThan(content.length);
  } finally {
    spy.mockRestore();
  }
  expect((await reader.read(game)).files.get('large.gif')?.length).toBe(content.length);
});
