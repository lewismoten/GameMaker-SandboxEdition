// The Library's catalog supplies the playback length without a request for the recording.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { newGame, serializeGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { indexCatalog, pageCatalog } from './cdGamesCatalog';
import { scan } from './cdGamesScan';

it('includes the recorded duration in the full catalog and keeps untimed walkthroughs listed', () => {
  const root = mkdtempSync(join(tmpdir(), 'gm-walk-catalog-'));
  try {
    const game = join(root, 'games/fixture');
    mkdirSync(join(game, 'disk'), { recursive: true });
    writeFileSync(join(game, 'about.json'), JSON.stringify({ title: 'Fixture' }));
    writeFileSync(join(game, 'disk/fixture.gam'), serializeGame(newGame()));
    const walk = join(game, 'walkthrough.json');
    writeFileSync(walk, JSON.stringify({ timeline: { fps: 24, frames: 60 } }));
    const { catalog } = scan(join(root, 'cd'));
    expect(indexCatalog(catalog)[0].walkthroughSeconds).toBe(2.5);
    expect(pageCatalog(catalog)[0]).not.toHaveProperty('walkthroughSeconds');

    writeFileSync(walk, '{}');
    const untimed = indexCatalog(scan(join(root, 'cd')).catalog)[0];
    expect(untimed.walkthrough).toBe('games/originals/fixture/walkthrough.json');
    expect(untimed.walkthroughSeconds).toBeUndefined();
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
