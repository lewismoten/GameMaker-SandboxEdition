// Check the figure output path from the guide's command working directory.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { OUT } from './artCourseKit';

describe.each([
  { name: 'LF', newline: '\n' },
  { name: 'CRLF', newline: '\r\n' },
])('$name checkout', ({ newline }) => {
  const guide = readFileSync(new URL('./README.md', import.meta.url), 'utf8').replace(/\r?\n/g, newline);

  it('explains the base directory of src/ paths in the guide header', () => {
    const header = guide.replace(/\r\n/g, '\n').split('\n\n')[1].replace(/\s+/g, ' ');
    expect(header).toContain('paths starting `src/` are under `web/`');
  });

  it('documents the Course 1 figure output relative to web/', () => {
    const entry = guide.split('\n').find((line) => line.startsWith('- `artCourseFigures.ts`'));
    const glob = entry?.match(/`([^`]+\/\*\.png)`/)?.[1];
    expect(glob).toBeDefined();
    const web = fileURLToPath(new URL('../', import.meta.url));
    expect(resolve(web, dirname(glob!))).toBe(resolve(OUT));
  });
});
