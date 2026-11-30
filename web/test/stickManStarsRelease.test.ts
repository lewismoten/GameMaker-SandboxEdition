// Look for the instructions both before and after a Pages release is cut.
import { expect, it } from 'vitest';

it('lists the five-star path and the purpose of starring a project in the Pages changes', () => {
  const notes = import.meta.glob<string>(['../../changes/unreleased/pages/*.md', '../../CHANGELOG.md', '../../changes/release/pages/*.md'], {
    eager: true,
    query: '?raw',
    import: 'default',
  });
  const changed = Object.values(notes).flatMap((text) =>
    text
      .split(/^### Changed$/m)
      .slice(1)
      .flatMap((section) => section.split(/^#/m)[0].split('\n')),
  );
  expect(changed).toContainEqual(expect.stringMatching(/^- .*Stick Man Stars.*five stars.*path.*project.*thank.*for later/i));
});
