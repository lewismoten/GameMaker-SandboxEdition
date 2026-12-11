// Build this package using only its own source and declared npm dependencies.
import { build } from 'vite';
import { readdirSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
const here = dirname(fileURLToPath(import.meta.url));
const sources = {
  iso9660: 'iso9660',
  audio: 'audio',
  'audio-files': 'audioFiles',
  'audio-wav': 'audioWav',
  colors: 'colors',
  'disk-diff': 'diskDiff',
  'fli-check': 'fliCheck',
  'look-alike': 'lookAlike',
  delta: 'delta',
  'color-reduce': 'colorReduce',
  'gif-shrink': 'gifShrink',
  'palette-reserve': 'paletteReserve',
  'block-merge': 'blockMerge',
  'release-notes': 'releaseNotes',
  palettes: 'palettes',
  drawing: 'drawing',
  'image/animatedGif': 'image/animatedGif',
  'image/png': 'image/png',
  'image/surface': 'image/surface',
  'mesh/fieldTrinket': 'mesh/fieldTrinket',
  'mesh/figureShapes': 'mesh/figureShapes',
  'mesh/mesh': 'mesh/mesh',
  'mesh/pixelFigure': 'mesh/pixelFigure',
  'mesh/sdfShapes': 'mesh/sdfShapes',
  'mesh/strokeText': 'mesh/strokeText',
  'mesh/trinketKinds': 'mesh/trinketKinds',
  'mesh/voxel': 'mesh/voxel',
  'mesh/surfaceNets': 'mesh/surfaceNets',
  'mesh/stl': 'mesh/stl',
  'mesh/meshCheck': 'mesh/meshCheck',
  'mesh/trinketTool': 'mesh/trinketTool',
  'mesh/tetraMesh': 'mesh/tetraMesh',
  'mesh/overhang': 'mesh/overhang',
  'mesh/zipFile': 'mesh/zipFile',
  'mesh/threeMf': 'mesh/threeMf',
  'mesh/colorBodies': 'mesh/colorBodies',
  'mesh/decimate': 'mesh/decimate',
  'embroidery/types': 'embroidery/types',
  'embroidery/geom': 'embroidery/geom',
  'embroidery/fill': 'embroidery/fill',
  'embroidery/satin': 'embroidery/satin',
  'embroidery/compile': 'embroidery/compile',
  'embroidery/strokeFont': 'embroidery/strokeFont',
  'embroidery/units': 'embroidery/units',
  'embroidery/dst': 'embroidery/dst',
  'embroidery/exp': 'embroidery/exp',
  'embroidery/pes': 'embroidery/pes',
  'embroidery/validate': 'embroidery/validate',
  'embroidery/limits': 'embroidery/limits',
  'embroidery/simulate': 'embroidery/simulate',
  'embroidery/svg': 'embroidery/svg',
  'mesh/sampledField': 'mesh/sampledField',
  'pack/meshPack': 'pack/meshPack',
  'pack/threeMfPack': 'pack/threeMfPack',
  images: 'images',
  'kit/blit': 'kit/blit',
  'kit/blockRoles': 'kit/blockRoles',
  'kit/blockTimers': 'kit/blockTimers',
  'kit/clips': 'kit/clips',
  'kit/eventLog': 'kit/eventLog',
  'kit/flashMeter': 'kit/flashMeter',
  'kit/gameSim': 'kit/gameSim',
  'kit/levelGen': 'kit/levelGen/index',
  'kit/levelGen/castle': 'kit/levelGen/castle',
  'kit/levelGen/dungeon': 'kit/levelGen/dungeon',
  'kit/levelGen/forest': 'kit/levelGen/forest',
  'kit/levelGen/furnish': 'kit/levelGen/furnish',
  'kit/levelGen/grid': 'kit/levelGen/grid',
  'kit/levelGen/interior': 'kit/levelGen/interior',
  'kit/levelGen/jumpModel': 'kit/levelGen/jumpModel',
  'kit/levelGen/needs': 'kit/levelGen/needs',
  'kit/levelGen/overworld': 'kit/levelGen/overworld',
  'kit/levelGen/platform': 'kit/levelGen/platform',
  'kit/levelGen/platformCap': 'kit/levelGen/platformCap',
  'kit/levelGen/platformReach': 'kit/levelGen/platformReach',
  'kit/levelGen/props': 'kit/levelGen/props',
  'kit/levelGen/town': 'kit/levelGen/town',
  'kit/laserClearance': 'kit/laserClearance',
  'kit/laserJoints': 'kit/laserJoints',
  'kit/laserLayout': 'kit/laserLayout',
  'kit/laserNest': 'kit/laserNest',
  'kit/laserPreview': 'kit/laserPreview',
  'kit/laserStock': 'kit/laserStock',
  'kit/laserPixels': 'kit/laserPixels',
  'kit/laserSvg': 'kit/laserSvg',
  'kit/music': 'kit/music',
  'kit/palette': 'kit/palette',
  'kit/pcText': 'kit/pcText',
  'kit/pixels': 'kit/pixels',
  'kit/reel': 'kit/reel',
  'kit/sceneSim': 'kit/sceneSim',
  'kit/shading': 'kit/shading',
  'kit/sound': 'kit/sound',
  'kit/mumble': 'kit/mumble',
  'kit/textBounds': 'kit/textBounds',
  'kit/vocRate': 'kit/vocRate',
  'kit/tune': 'kit/tune',
  'kit/ticks': 'kit/ticks',
  'kit/microText': 'kit/microText',
  'kit/tiledSigns': 'kit/tiledSigns',
  'kit/transforms': 'kit/transforms',
  'kit/coverPaint': 'kit/coverPaint',
  'kit/palRamps': 'kit/palRamps',
  'kit/quantize': 'kit/quantize',
  'kit/sdftext': 'kit/sdftext',
  'kit/dastImage': 'kit/dastImage',
  'kit/dastSymmetry': 'kit/dastSymmetry',
  'kit/tar': 'kit/tar',
  'kit/peResources': 'kit/peResources',
  'kit/raytrace': 'kit/raytrace',
  'kit/actors': 'kit/actors',
  'kit/screenText': 'kit/screenText',
  'kit/road3d': 'kit/road3d',
  'kit/saveSlots': 'kit/saveSlots',
  'kit/png': 'kit/png',
  'kit/photo': 'kit/photo',
  'kit/levelPicture': 'kit/levelPicture',
  'kit/synthParts': 'kit/synthParts',
  'kit/song': 'kit/song',
  'kit/songFx': 'kit/songFx',
  'kit/fadeOut': 'kit/fadeOut',
  'kit/fliClips': 'kit/fliClips',
  'kit/fliShrink': 'kit/fliShrink',
  'kit/levelGrid': 'kit/levelGrid',
  'kit/pathAt': 'kit/pathAt',
  'kit/recordedDemo': 'kit/recordedDemo',
  'kit/hopBot': 'kit/hopBot',
  'kit/align': 'kit/align',
  'kit/sceneInit': 'kit/sceneInit',
  'kit/routeChecks': 'kit/routeChecks',
  'kit/disk': 'kit/disk',
  'kit/menuVersion': 'kit/menuVersion',
  'kit/textfit': 'kit/textfit',
  'kit/audioEvents': 'kit/audioEvents',
  'kit/cameraLog': 'kit/cameraLog',
  'kit/palMerge': 'kit/palMerge',
  'kit/shareBlocks': 'kit/shareBlocks',
  'kit/tiledSignFont': 'kit/tiledSignFont',
  'menu-version': 'menuVersionEntry',
  microFont: 'microFont',
  'music/compose': 'music/compose',
  simulation: 'simulation',
  text: 'text',
  'formats/blocks': 'formats/blocks',
  'formats/character': 'formats/character',
  'formats/game': 'formats/game',
  'formats/map': 'formats/map',
  'formats/monster': 'formats/monster',
  'formats/palette': 'formats/palette',
  'formats/gif': 'formats/gif',
  'formats/graphicScripts': 'formats/graphicScripts',
  'formats/sound': 'formats/sound',
  'formats/fli': 'formats/fli',
  'formats/fliLimits': 'formats/fliLimits',
  'formats/voc': 'formats/voc',
  'formats/recording': 'formats/recording',
  'formats/cmf': 'formats/cmf',
};
const entry = Object.fromEntries(Object.entries(sources).map(([name, file]) => [name, resolve(here, 'src', file + '.ts')]));
rmSync(resolve(here, 'dist'), { recursive: true, force: true });
await build({
  configFile: false,
  root: here,
  base: './',
  publicDir: false,
  logLevel: 'warn',
  build: {
    target: 'es2022',
    outDir: resolve(here, 'dist'),
    emptyOutDir: true,
    lib: { entry, formats: ['es'], fileName: (_format, name) => name + '.js' },
    rollupOptions: { external: [/^node:/, /^@lewismoten\//] },
  },
  worker: { format: 'es' },
});
execFileSync(process.execPath, [createRequire(import.meta.url).resolve('typescript/bin/tsc'), '-p', resolve(here, 'tsconfig.build.json')], {
  stdio: 'inherit',
});
// NodeNext declarations keep explicit relative JS extensions.
function finish(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = resolve(dir, e.name);
    if (e.isDirectory()) finish(p);
    else if (e.name.endsWith('.d.ts'))
      writeFileSync(
        p,
        readFileSync(p, 'utf8').replace(/(from\s+|import\s*\()(['"])(\.[^'"]+)\2/g, (_all, lead, q, s) => {
          const target = resolve(dir, s);
          return lead + q + s + (existsSync(target + '.d.ts') ? '.js' : existsSync(resolve(target, 'index.d.ts')) ? '/index.js' : '') + q;
        }),
      );
  }
}
finish(resolve(here, 'dist/types'));
// Every export without a wildcard must name a file the build made, or the published package breaks on import.
const exportMap = JSON.parse(readFileSync(resolve(here, 'package.json'), 'utf8')).exports;
const missing = Object.entries(exportMap)
  .filter(([key, v]) => !key.includes('*') && v && typeof v === 'object' && v.import && !existsSync(resolve(here, v.import)))
  .map(([key]) => key);
// A wildcard export (./kit/*) promises every module in its source folder, so each one needs a built file too.
for (const [key, v] of Object.entries(exportMap)) {
  if (!key.endsWith('/*') || !v || typeof v !== 'object' || !v.import) continue;
  const folder = key.slice(2, -2);
  // `*` also matches slashes, so ./kit/* promises kit/levelGen/grid too; a folder's index is its own export.
  for (const file of readdirSync(resolve(here, 'src', folder), { recursive: true })) {
    if (!file.endsWith('.ts') || file.endsWith('.test.ts') || file.endsWith('.d.ts') || file.endsWith('/index.ts')) continue;
    const sub = `./${folder}/${file.slice(0, -3)}`;
    if (!(sub in exportMap) && !existsSync(resolve(here, v.import.replace('*', file.slice(0, -3))))) missing.push(sub);
  }
}
if (missing.length) throw new Error(`Exports with no built file (add them to build.js): ${missing.join(', ')}`);
