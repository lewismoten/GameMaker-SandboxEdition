// Builds Linux downloads (<Title>.tar.gz: the game's folder with play.sh, the players for
// x86_64 and aarch64, game.html, an icon and install scripts) of the CD's games, or of any
// one-web-page export, with the same code the web app's "Download for Linux" runs
// (src/export/linuxApp.ts). Run from web/:
//
//   npx vite-node scripts/linuxTar.ts teddy goat realm     some catalog games, by id
//   npx vite-node scripts/linuxTar.ts --all                every game the web app offers for download
//                                                         (export/downloadable.ts: not other authors' games)
//   npx vite-node scripts/linuxTar.ts --html mygame.html --title "My Game" --id mygame
//   ... --out <dir>                                        instead of ../dist/linux
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { runNativeDownload } from './nativeDownloadCli';
import { folderName, LINUX_ARCHES, linuxTarGz, type LinuxArch } from '../src/export/linuxApp';

const web = resolve(__dirname, '..');
const players = Object.fromEntries(LINUX_ARCHES.map((a) => [a, new Uint8Array(readFileSync(resolve(web, `public/linux/GameMakerPlayer-${a}`)))])) as Record<
  LinuxArch,
  Uint8Array
>;

runNativeDownload('linux', [], async (game, out, date) => {
  const file = join(out, `${folderName(game.title)}.tar.gz`);
  writeFileSync(file, await linuxTarGz({ ...game, players }, date));
  console.log(file);
});
