// Check the figure output path from the guide's command working directory.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { OUT } from './artCourseKit';

describe.each([
  { name: 'LF', newline: '\n' },
  { name: 'CRLF', newline: '\r\n' },
])('$name checkout', ({ newline }) => {
  const guide = readFileSync(new URL('./README.md', import.meta.url), 'utf8').replace(/\r?\n/g, newline);

  const introduction = (text: string) =>
    text
      .replace(/\r\n/g, '\n')
      .replace(/<!--[\s\S]*?-->/g, '')
      .split('\n\n')
      .filter((part) => part.trim())[1]
      .replace(/\s+/g, ' ');

  it('explains the base directory of src/ paths in the guide header', () => {
    expect(introduction(guide)).toContain('paths starting `src/` are under `web/`');
  });

  it('ignores a convention sentence hidden in an HTML comment', () => {
    const hidden = guide.replace('paths starting `src/` are under `web/`', '<!-- paths starting `src/` are under `web/` -->');
    expect(hidden).not.toBe(guide);
    expect(introduction(hidden)).not.toContain('paths starting `src/` are under `web/`');
  });

  it('names the script-local folders instead of sending them to web/src/', () => {
    const header = introduction(guide);
    for (const dir of ['release', 'narrate', 'mcp']) {
      expect(existsSync(new URL(`./${dir}/`, import.meta.url))).toBe(true);
      expect(header).toContain(`\`${dir}/\``);
    }
    expect(header).toMatch(/`release\/`, `narrate\/` and `mcp\/` are folders here/);
    expect(header).toContain('in this repository');
  });

  it('documents the Course 1 figure output relative to web/', () => {
    const entry = guide.split('\n').find((line) => line.startsWith('- `artCourseFigures.ts`'));
    const glob = entry?.match(/`([^`]+\/\*\.png)`/)?.[1];
    expect(glob).toBeDefined();
    const web = fileURLToPath(new URL('../', import.meta.url));
    expect(resolve(web, dirname(glob!))).toBe(resolve(OUT));
  });
});
