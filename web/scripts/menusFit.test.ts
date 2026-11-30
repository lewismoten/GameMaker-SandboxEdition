// A browser launch failure must release the server started by the menu checker.
import { once } from 'node:events';
import { connect, createServer } from 'node:net';
import { expect, it, vi } from 'vitest';
import * as perf from './perfLib';

it('releases the listening port when Chromium launch rejects', async () => {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Expected a TCP port');
    vi.spyOn(perf, 'target').mockResolvedValue({ base: `http://127.0.0.1:${address.port}`, stop: () => server.close() });
    const failure = new Error('Chromium launch failed');
    vi.spyOn(perf, 'launch').mockRejectedValue(failure);

    await expect(import('./menusFit')).rejects.toThrow(failure);
    const probe = connect(address.port, '127.0.0.1');
    try {
      await expect(once(probe, 'connect')).rejects.toMatchObject({ code: 'ECONNREFUSED' });
    } finally {
      probe.destroy();
    }
  } finally {
    if (server.listening) server.close();
    vi.restoreAllMocks();
  }
});
