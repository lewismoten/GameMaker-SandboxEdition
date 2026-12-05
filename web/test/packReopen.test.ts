// A cached slide list can name pictures before the pack has replayed their entries.
import { gzipSync } from 'node:zlib';
import { encodePack } from '@lewismoten/gamemaker-sandbox-archives/pack';
import { createZip } from '@lewismoten/gamemaker-sandbox-archives/zip';
import { afterEach, expect, it, vi } from 'vitest';
import { streamHostedGame } from '../src/project/streamGame';

afterEach(() => vi.unstubAllGlobals());

it.each(['gmpak', 'zip'])('reopens a cached .%s slide list with all its files and no further requests', async (extension) => {
  const members: [string, Uint8Array][] = [
    ['title.lst', new TextEncoder().encode('TITLE.GIF 5\r\n')],
    ['title.gif', Uint8Array.of(1)],
  ];
  const archive = extension === 'zip' ? await createZip(members.map(([name, data]) => ({ name, data }))) : gzipSync(encodePack(members));
  const path = 'games/slides/';
  const pack = `slides.${extension}`;
  const url = `./${path}${pack}`;
  const fetch = vi.fn(async (request: string) => (request === url ? new Response(new Uint8Array(archive)) : new Response(null, { status: 404 })));
  vi.stubGlobal('fetch', fetch);
  const names = members.map(([name]) => name).sort();
  const entry = { id: 'slides', title: 'Slides', kind: 'gameware' as const, path, pack, files: names, gam: null };

  const first = streamHostedGame(entry);
  await first.done;
  expect(first.files.names()).toEqual(names);
  expect(fetch.mock.calls.map(([request]) => request)).toEqual([url]);

  fetch.mockClear();
  const second = streamHostedGame(entry);
  await second.done;
  expect(second.files.names()).toEqual(names);
  expect(fetch).not.toHaveBeenCalled();
});
