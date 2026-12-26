// Builds Mac disk images (.dmg) of the CD's games, or of any one-web-page export, with the
// same code the web app's "Download for Mac" runs (src/export/macApp.ts). Run from web/:
//
//   npx vite-node scripts/macDmg.ts teddy goat realm      some catalog games, by id
//   npx vite-node scripts/macDmg.ts --all                 every game the web app offers for download
//                                                         (export/downloadable.ts: not other authors' games)
//   npx vite-node scripts/macDmg.ts --html mygame.html --title "My Game" --id mygame
//   ... --zip                                              a .zip of the app as well
//   ... --out <dir>                                        instead of ../dist/mac
//
// The images are written in plain JavaScript (an ISO 9660 + Rock Ridge image that macOS
// mounts like any .dmg), so this runs anywhere, including Linux CI. On a Mac, signing and
// notarizing can be switched on for when there is an Apple Developer ID:
//
//   MAC_SIGN_IDENTITY="Developer ID Application: Name (TEAMID)"   codesign the app with it
//                                    (hardened runtime) and build a compressed UDZO image
//                                    with hdiutil instead
//   MAC_NOTARY_PROFILE=<profile>      then notarize it (xcrun notarytool submit --wait, with a
//                                    profile saved by `xcrun notarytool store-credentials`)
//                                    and staple the ticket to the image
//   MAC_UDZO=1                        hdiutil UDZO image even without an identity (ad-hoc)
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { runNativeDownload } from './nativeDownloadCli';
import { appName, dmgWindow, macAppDmg, macAppFiles, macAppZip, macNotices, NOTICES_FILE, type MacAppOptions } from '../src/export/macApp';

const web = resolve(__dirname, '..');
const player = new Uint8Array(readFileSync(resolve(web, 'public/mac/GameMakerPlayer')));
const identity = process.env.MAC_SIGN_IDENTITY;
const notary = process.env.MAC_NOTARY_PROFILE;
const udzo = !!identity || !!process.env.MAC_UDZO;

/** With hdiutil: the app signed (by `identity`, or ad-hoc), on a compressed image, notarized if asked. */
async function hdiutilDmg(o: MacAppOptions, file: string): Promise<void> {
  const stage = mkdtempSync(join(tmpdir(), 'gm-dmg-'));
  try {
    const { name, files } = await macAppFiles(o);
    for (const f of files) {
      mkdirSync(dirname(join(stage, f.path)), { recursive: true });
      writeFileSync(join(stage, f.path), f.data!, { mode: f.mode });
    }
    symlinkSync('/Applications', join(stage, 'Applications'));
    writeFileSync(join(stage, NOTICES_FILE), macNotices(o.audio));
    writeFileSync(join(stage, '.DS_Store'), dmgWindow(name));
    const app = join(stage, name);
    if (identity) execFileSync('codesign', ['--force', '--deep', '--options', 'runtime', '--timestamp', '--sign', identity, app], { stdio: 'inherit' });
    execFileSync('codesign', ['--verify', '--deep', '--strict', app], { stdio: 'inherit' });
    rmSync(file, { force: true });
    execFileSync('hdiutil', ['create', '-quiet', '-volname', name.replace(/\.app$/, ''), '-srcfolder', stage, '-format', 'UDZO', '-ov', file], {
      stdio: 'inherit',
    });
    if (identity) execFileSync('codesign', ['--sign', identity, '--timestamp', file], { stdio: 'inherit' });
    if (notary) {
      execFileSync('xcrun', ['notarytool', 'submit', file, '--keychain-profile', notary, '--wait'], { stdio: 'inherit' });
      execFileSync('xcrun', ['stapler', 'staple', file], { stdio: 'inherit' });
    }
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

runNativeDownload('mac', ['--zip'], async (game, out, date) => {
  const options = { ...game, player };
  const base = join(out, appName(game.title).replace(/\.app$/, ''));
  if (udzo) await hdiutilDmg(options, `${base}.dmg`);
  else writeFileSync(`${base}.dmg`, await macAppDmg(options, date));
  if (process.argv.includes('--zip')) writeFileSync(`${base}.zip`, await macAppZip(options, date));
  console.log(`${base}.dmg`);
});
