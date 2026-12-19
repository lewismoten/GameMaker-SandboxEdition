// In fast mode, skip the measured cases by the same file and suite-qualified name as vitest list.
import { beforeEach } from 'vitest';
import slow from './slowTests.json';

const SLOW = new Set(Object.entries(slow.tests).flatMap(([file, names]) => names.map((name) => `${file} > ${name}`)));

beforeEach((ctx) => {
  if (SLOW.has(ctx.task.fullName)) ctx.skip();
});
