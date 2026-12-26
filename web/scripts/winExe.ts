// Builds Windows programs (.exe) of the CD's games, or of any one-web-page export, with the
// same code the web app's "Download for Windows" runs (src/export/winApp.ts). Run from web/:
//
//   npx vite-node scripts/winExe.ts teddy goat realm      some catalog games, by id
//   npx vite-node scripts/winExe.ts --all                 every game the web app offers for download
//                                                         (export/downloadable.ts: not other authors' games)
//   npx vite-node scripts/winExe.ts --html mygame.html --title "My Game" --id mygame
//   ... --zip                                              a .zip of each program as well
//   ... --arm64                                            programs for Windows on Arm as well
//                                                         ("<Title> (Arm).exe"); x64 ones run there too
//   ... --out <dir>                                        instead of ../dist/win
//
// The programs are written in plain JavaScript, so this runs anywhere, including Linux CI.
// They are not code-signed. With a certificate, sign them afterwards on Windows
// (signtool sign /fd sha256 /tr <timestamp server> /td sha256 ...); signing adds a
// certificate table after the resources, which winApp.ts never needs to touch again.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { runNativeDownload } from './nativeDownloadCli';
import { exeName, winExe, winExeZip, type WinArch } from '../src/export/winApp';

const web = resolve(__dirname, '..');
const arches: WinArch[] = process.argv.includes('--arm64') ? ['x64', 'arm64'] : ['x64'];
const players = Object.fromEntries(arches.map((a) => [a, new Uint8Array(readFileSync(resolve(web, `public/win/GameMakerPlayer-${a}.exe`)))])) as Record<
  WinArch,
  Uint8Array
>;

runNativeDownload('win', ['--zip', '--arm64'], async (game, out, date) => {
  for (const arch of arches) {
    const base = join(out, exeName(game.title).replace(/\.exe$/, '') + (arch === 'arm64' ? ' (Arm)' : ''));
    const options = { ...game, player: players[arch] };
    writeFileSync(`${base}.exe`, await winExe(options));
    if (process.argv.includes('--zip')) writeFileSync(`${base}.zip`, await winExeZip(options, date));
    console.log(`${base}.exe`);
  }
});
