// Check what happens to the file and its scene reference when a rename is accepted or canceled.
import { describe, expect, it } from 'vitest';
import { GameFiles } from '../../project/files';
import { Project } from '../core/project';
import { newGame, serializeGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { renameFile } from './renameFile';

function project() {
  const game = newGame();
  game.scenes[0].files[0] = 'pic.gif';
  const list = new TextEncoder().encode('pic.gif 3\r\n');
  return new Project(
    'test',
    'Rename',
    'main.gam',
    new GameFiles([
      ['main.gam', serializeGame(game)],
      ['pic.gif', new Uint8Array([1])],
      ['show.lst', list],
    ]),
  );
}

describe('renameFile', () => {
  it('leaves everything untouched when the confirmation is declined', async () => {
    const p = project();
    const before = p.game().scenes[0].files[0];
    let asked = '';
    const done = await renameFile(p, 'pic.gif', 'art.gif', async (message) => ((asked = message), false));
    expect(done).toBe(false);
    expect(asked).toContain('show.lst');
    expect(p.files.has('pic.gif')).toBe(true);
    expect(p.files.has('art.gif')).toBe(false);
    expect(p.game().scenes[0].files[0]).toBe(before);
  });
  it('moves the file and its scene slot once confirmed', async () => {
    const p = project();
    expect(await renameFile(p, 'pic.gif', 'art.gif', async () => true)).toBe(true);
    expect(p.files.has('pic.gif')).toBe(false);
    expect(p.files.has('art.gif')).toBe(true);
    expect(p.game().scenes[0].files[0]).toBe('art.gif');
  });
});
