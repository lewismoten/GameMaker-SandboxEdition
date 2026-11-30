// Run the text-fit CLI on a paper screen whose heading extends past the left edge.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { newGame, serializeGame } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { encodeGif } from '@lewismoten/gamemaker-sandbox-engine/formats/gif';
import { expect, it } from 'vitest';

it.each([
  ['compact', JSON.stringify({ series: 'starter' })],
  ['pretty-printed', JSON.stringify({ series: 'starter' }, null, 2)],
])('reports the overwide paper heading with %s Starter metadata', (_, metadata) => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const scratch = join(root, '.tmp');
  mkdirSync(scratch, { recursive: true });
  const fixture = mkdtempSync(join(scratch, 'textfit-'));
  try {
    const disk = join(fixture, 'disk');
    mkdirSync(disk);
    writeFileSync(join(fixture, 'about.json'), metadata);
    const game = newGame();
    game.scenes[0].files[2] = 'paper.gif';
    writeFileSync(join(disk, 'paper.gam'), serializeGame(game));
    const width = 320;
    const height = 200;
    const pixels = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) pixels.fill(1, y * width + 22, y * width + 298);
    pixels.fill(2, 10 * width + 10, 10 * width + 60);
    const palette = new Uint8Array(768);
    palette.set([63, 63, 63, 10, 10, 63], 3);
    writeFileSync(join(disk, 'paper.gif'), encodeGif({ width, height, pixels, palette }));

    const result = spawnSync(
      process.execPath,
      ['node_modules/vite-node/vite-node.mjs', '-c', 'scripts/game-build.config.mjs', 'games/kit/textfitCheck.ts', relative(join(root, 'games'), fixture)],
      { cwd: root, encoding: 'utf8' },
    );
    expect(result.stdout).toContain('the heading is wider than its paper (12 pixels of its ink beyond the edges)');
    expect(result.status).toBe(1);
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});
