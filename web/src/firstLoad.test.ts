// What each page and editor loads up front stays small: walks the imports each entry reaches
// before anything is loaded on demand (importWalk.ts), and fails if one brings in something
// that should wait until it is used (the magazine, the desk, the level check's explorer, the
// engine…). The chain in a failure shows which import to make dynamic.
import { describe, expect, it } from 'vitest';
import { chains, reachable } from './importWalk';

const DOS_EXPORT = /^export\/(exportDos|dosInstall|dosFloppies)\.ts$/;

const CHECK_RUN = /^editor\/check\/(explore|sim|playtest|report|live)\.ts$/;

const RULES: [entry: string, mustNot: [what: string, match: RegExp][]][] = [
  [
    'main.ts',
    [
      ['DOS export and installation support', DOS_EXPORT],
      ['the desk, the magazine or the level check', /^(desk|manual\/magazine|editor\/check)\//],
      ['the Library or the paper in the boxes', /^(library|manual\/printables)\//],
      // only the ? button, its page list and the last-visit day: the tour itself loads when one starts
      ['the guided tour', /^tour\/(?!tourButton\.|tourPages\.|steps\.|seenDay\.)/],
    ],
  ],
  [
    'modernUi.ts',
    [
      ['DOS export and installation support', DOS_EXPORT],
      ['the desk, the magazine or the level check', /^(desk|manual\/magazine|editor\/check)\//],
      ['the Library', /^library\//],
      ['new game and importing', /^editor\/shell\/homeImport\.ts$/],
      ['the engine', /^engine\//],
      ['the home page on a direct project route', /^editor\/shell\/home\.ts$/],
    ],
  ],
  [
    'desk/desk.ts',
    [
      ['the magazine or the level check', /^(manual\/magazine|editor\/check)\//],
      ['the felt eggs’ art', /^eggs\/eggArt\.ts$/],
      ['the enlarged gamepad controls', /^desk\/pc\/gamePadPanel\.ts$/],
    ],
  ],
  [
    'dosPage/dosPage.ts',
    [
      ['registration panels before GM asks', /^retro\/gmReg\/reg(Side|GuidePanel|CardPanel)\.ts$/],
      ['FLAGS handlers and achievement catalog', /^(retro\/hacks\/flags(Items|Help)|achievements\/catalog)\.ts$/],
    ],
  ],
  ['retro/gm.ts', [['the editor’s blank-file templates', /^editor\/shell\/templates\.ts$/]]],
  ['play.ts', [['the screenshot PNG encoder', /packages\/tools\/src\/image\/png\.ts$/]]],
  ['gfx/gameShots.ts', [['live title rendering before a built picture is tried', /^gfx\/titlePicture\.ts$/]]],
  ['export/exportDos.ts', [['installation support', /^export\/(dosInstall|dosFloppies)\.ts$/]]],
  ['export/exportWebPlayer.ts', [['DOS ZIP export', DOS_EXPORT]]],
  ['assistant/tools/checkTools.ts', [['DOS ZIP export', DOS_EXPORT]]],
  [
    'editor/shell/home.ts',
    [
      ['the desk, the magazine or the level check', /^(desk|manual\/magazine|editor\/check)\//],
      ['the Library', /^library\//],
      ['new game and importing', /^editor\/shell\/homeImport\.ts$/],
      ['the engine', /^engine\//],
      ['live title rendering for prebuilt pictures', /^gfx\/titlePicture\.ts$/],
    ],
  ],
  // a new game's opening: its fields and preview up front, the cards' renderer when the game is made
  ['editor/shell/homeImport.ts', [['the opening cards’ renderer', /^editor\/tools\/opening\/openingCards\.ts$/]]],
  ['manual/magazine/viewer.ts', [['the Shareware Shelf’s list', /^manual\/magazine\/data\//]]],
  ['editor/shell/workspace.ts', [['the engine', /^engine\//]]],
  [
    'editor/editors/map/map.ts',
    [
      ['the Level check panel', /^editor\/editors\/map\/check\/checkPanel\.ts$/],
      ['the block editor', /^editor\/editors\/blocks\/blocks\.ts$/],
      ['the level check’s explorer and report', CHECK_RUN],
      ['the engine', /^engine\//],
    ],
  ],
  ...['blocks/blocks', 'monsters/monsters', 'sounds/sounds', 'integrator/integrator', 'character/character'].map((e): [string, [string, RegExp][]] => [
    `editor/editors/${e}.ts`,
    [['the level check’s explorer and report', CHECK_RUN]],
  ]),
  ...['blocks/blocks', 'monsters/monsters', 'sounds/sounds', 'integrator/integrator'].map((e): [string, [string, RegExp][]] => [
    `editor/editors/${e}.ts`,
    [['the engine', /^engine\//]],
  ]),
];

describe('what loads up front', () => {
  for (const [entry, mustNot] of RULES)
    for (const [what, match] of mustNot)
      it(`${entry} doesn't bring in ${what}`, () => {
        const graph = reachable(entry, { dynamic: false });
        expect(graph.size).toBeGreaterThan(3); // the walk found the entry's imports
        expect(chains(graph, match)).toEqual([]);
      });
});
