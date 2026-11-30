// Importing checkout paths should not probe the private notes directory.
import { existsSync } from 'node:fs';
import { expect, it, vi } from 'vitest';

vi.mock('node:fs', { spy: true });

it('resolves the notes path without checking whether it exists', async () => {
  const { forLewis } = await import('./mainCheckout');
  expect(existsSync).not.toHaveBeenCalledWith(forLewis);
});
