// The Beltway song's header comment names the game it belongs to (Round and Round), not another game.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('beltway song header', () => {
  it("credits the song to the game's own title", () => {
    const about = JSON.parse(readFileSync('../games/beltway/about.json', 'utf8')) as { title: string };
    const first = readFileSync('../games/beltway/src/song.ts', 'utf8').split('\n')[0];
    expect(first.toUpperCase()).toContain(about.title.toUpperCase());
    expect(first).not.toContain('TO THE HORIZON');
  });
});
