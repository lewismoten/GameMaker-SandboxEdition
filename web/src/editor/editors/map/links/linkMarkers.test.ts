// Adding an exit and tapping the map places that new exit, never an older one.
import { describe, expect, it, vi } from 'vitest';
import { ADVTYPE, emptyScene, newGame, type Game } from '@lewismoten/gamemaker-sandbox-engine/formats/game';

/** Just enough of an element for linkMarkers' rendering. */
function el() {
  return {
    style: { setProperty() {} },
    classList: { toggle() {}, remove() {} },
    className: '',
    textContent: '',
    title: '',
    hidden: false,
    setAttribute() {},
    addEventListener() {},
    append() {},
    remove() {},
    focus() {},
  };
}
vi.mock('../../../core/ui', () => ({ h: () => el(), modal: vi.fn(), toast: vi.fn() }));
vi.mock('./linkPopover', () => ({ linkPopover: () => ({ close() {}, refresh() {} }) }));

/** Title → Level 1 (scene 2, with `exits` exits) → Level 2 (scene 3). */
function game(exits: number): Game {
  const g = newGame('Test');
  for (const name of ['Level 1', 'Level 2']) {
    const s = emptyScene(ADVTYPE);
    s.desc = name;
    g.scenes.push(s);
  }
  g.scenes[0].links[0] = { toScene: 2, from: { x: 0, y: 0 }, to: { x: 5, y: 6 } };
  for (let i = 0; i < exits; i++) g.scenes[2].links[i] = { toScene: 3, from: { x: 40 + i, y: 12 }, to: { x: 1, y: 2 + i } };
  return g;
}

async function setup(exits: number, arrange?: (g: Game) => void) {
  const { linkMarkers } = await import('./linkMarkers');
  let g = game(exits);
  arrange?.(g);
  const listeners: ((name: string) => void)[] = [];
  const project = {
    gam: 'GAME.GAM',
    game: () => g,
    saveGame(next: Game) {
      g = next;
      for (const f of listeners) f('GAME.GAM');
    },
    onChange(f: (name: string) => void) {
      listeners.push(f);
      return () => {};
    },
  };
  const markers = linkMarkers({
    project,
    scenes: [2],
    canvas: { parentElement: { append() {} } },
    block: () => 8,
    wrapped: false,
    remember() {},
    redraw() {},
  } as unknown as Parameters<typeof linkMarkers>[0]);
  markers.render();
  return { markers, froms: () => g.scenes[2].links.filter((l) => l.toScene === 3).map((l) => l.from) };
}

describe('placing an added exit', () => {
  it('can add two exits from the same viewport center and place the second', async () => {
    const { markers, froms } = await setup(0);
    const center = { x: 50, y: 50 };
    expect(markers.addExit(center)).toBe('out:2:0');
    expect(markers.addExit(center)).toBe('out:2:1');
    expect(markers.placeExit({ x: 12, y: 5 })).toBe(true);
    expect(froms()).toEqual([center, { x: 12, y: 5 }]);
  });

  it('keeps the new exit clear of multiple arrivals near the right edge', async () => {
    const { markers, froms } = await setup(0, (g) => {
      g.scenes[0].links[0].to = { x: 89, y: 5 };
      g.scenes[3].links[0] = { toScene: 2, from: { x: 10, y: 5 }, to: { x: 93, y: 5 } };
    });
    expect(markers.addExit({ x: 89, y: 5 })).toBe('out:2:0');
    const [at] = froms();
    expect(Math.abs(at.y - 5) > 2 || at.x < 87 || at.x > 95).toBe(true);
  });

  it('finds an arrival when the destination already has an exit on its default block', async () => {
    const { markers } = await setup(0, (g) => {
      g.scenes[3].links[0] = { toScene: 1, from: { x: 50, y: 50 }, to: { x: 0, y: 0 } };
    });
    expect(markers.addExit({ x: 20, y: 20 })).toBe('out:2:0');
  });

  it('can add an exit to an imported map with an off-map arrival', async () => {
    const { markers, froms } = await setup(0, (g) => {
      g.scenes[0].links[0].to = { x: 255, y: 255 };
    });
    const center = { x: 20, y: 20 };
    expect(markers.addExit(center)).toBe('out:2:0');
    expect(froms()).toEqual([center]);
  });

  it('moves the new exit to the tapped block and leaves the old one', async () => {
    const { markers, froms } = await setup(1);
    expect(markers.addExit({ x: 20, y: 20 })).toBe('out:2:1');
    expect(markers.placeExit({ x: 12, y: 5 })).toBe(true);
    expect(froms()).toEqual([
      { x: 40, y: 12 },
      { x: 12, y: 5 },
    ]);
  });

  it('arms nothing when an add is rejected, so the next tap changes no exit', async () => {
    const { markers, froms } = await setup(19);
    expect(markers.addExit({ x: 20, y: 20 })).toBe('out:2:19');
    // Esc cancels that placing; the scene now has all 20 exits, so the next add is rejected
    const before = froms();
    expect(markers.addExit({ x: 30, y: 30 })).toBeUndefined();
    expect(markers.placeExit({ x: 12, y: 5 })).toBe(false);
    expect(froms()).toEqual(before);
  });
});
