// Selects catalog games or an HTML file and prepares the shared inputs for native download writers.
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cdCatalog, cdFiles } from './cdGames';
import { checkNamedDownload } from './namedDownload';
import { buildSinglePageTemplate } from './singlePageBuild';
import { catalogDownloadable } from '../src/export/downloadable';
import { fictionNote } from '../src/export/fiction';
import { boxColors, iconPicture, type MacAppOptions } from '../src/export/macApp';
import { recordedAudioNotice, recordedClips } from '../src/export/recordedAudio';
import { encodeGame, fillPage } from '../src/export/singlePage';
import { GameFiles } from '../src/project/files';

type WriteDownload = (game: Omit<MacAppOptions, 'player'>, out: string, date: Date) => Promise<void>;

async function buildDownloads(platform: string, extraFlags: string[], write: WriteDownload): Promise<void> {
  const args = process.argv.slice(2);
  function arg(name: string): string | undefined {
    const i = args.indexOf(name);
    return i < 0 ? undefined : args[i + 1];
  }
  const out = resolve(arg('--out') ?? resolve(__dirname, '../../dist', platform));
  const date = new Date(Date.UTC(2026, 0, 1, 12));
  mkdirSync(out, { recursive: true });
  const html = arg('--html');
  if (html) {
    const title = arg('--title') ?? 'Game';
    await write({ title, id: arg('--id') ?? title, html: readFileSync(html, 'utf8') }, out, date);
    return;
  }

  const flags = new Set(['--all', ...extraFlags]);
  const valued = new Set(['--html', '--title', '--id', '--out']);
  const ids = args.filter((a, i) => !flags.has(a) && !valued.has(a) && !valued.has(args[i - 1]));
  const cd = resolve(__dirname, '../../cd');
  const catalog = cdCatalog(cd);
  const named = ids.map((id) => {
    const entry = catalog.find((e) => e.id === id);
    if (!entry) throw new Error(`No game "${id}" in the catalog.`);
    return entry;
  });
  named.forEach(checkNamedDownload);
  const picked = args.includes('--all') ? catalog.filter(catalogDownloadable) : named;
  if (!picked.length) throw new Error('Name the games (catalog ids), --all, or --html <file>.');

  const template = await buildSinglePageTemplate();
  const where = cdFiles(cd);
  for (const e of picked) {
    const entries: [string, Uint8Array][] = e.files.map((n) => [n, new Uint8Array(readFileSync(where.get(`${e.path}${n}`)!))]);
    const files = new GameFiles(entries);
    const game = await encodeGame({ id: e.id, title: e.title, gam: e.gam!, notice: e.notice }, entries);
    await write(
      {
        title: e.title,
        id: e.id,
        html: fillPage(template, game, { blurb: e.blurb, author: e.author, company: e.company, year: e.year }),
        author: e.author ?? e.company,
        year: e.year,
        fiction: fictionNote(e),
        picture: iconPicture(files, e.gam!),
        audio: recordedAudioNotice(recordedClips(files)),
        colors: boxColors(e.original?.box),
      },
      out,
      date,
    );
  }
}

export function runNativeDownload(platform: string, extraFlags: string[], write: WriteDownload): void {
  buildDownloads(platform, extraFlags, write).catch((e: Error) => {
    console.error(e.message);
    process.exit(1);
  });
}
