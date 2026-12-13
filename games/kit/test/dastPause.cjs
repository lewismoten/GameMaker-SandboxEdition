// Pause a real DAST child at a filesystem operation until its parent releases that barrier.
const fs = require('node:fs');
const { join, dirname } = require('node:path');
const { syncBuiltinESMExports } = require('node:module');

const pauses = new Set(process.env.DAST_TEST_PAUSES.split(','));
const lock = join(process.env.DAST_TEST_OUT, '.dast-lock');
function pause(point) {
  if (!pauses.delete(point)) return;
  fs.writeSync(1, `PAUSE ${point} pid=${process.pid} ${new Date().toISOString()}\n`);
  const gate = join(process.cwd(), `resume-${process.pid}`);
  const sleeper = new Int32Array(new SharedArrayBuffer(4));
  const deadline = Date.now() + 60_000;
  while (!fs.existsSync(gate)) {
    if (Date.now() >= deadline) throw new Error(`Scheduling barrier timed out: ${point}`);
    Atomics.wait(sleeper, 0, 0, 5);
  }
  fs.unlinkSync(gate);
}

const write = fs.writeFileSync;
fs.writeFileSync = function (path, data, ...args) {
  if (data === `${process.pid}\n`) pause('before-stamp');
  const result = write(path, data, ...args);
  if (path === join(process.env.DAST_TEST_OUT, 'candidates.json')) pause('between-indexes');
  return result;
};

// Old writers park the lock by rename. New writers unlink the exact stale stamp
// (or a legacy regular file). Preserve each syscall, including its failure.
for (const method of ['renameSync', 'unlinkSync']) {
  const original = fs[method];
  fs[method] = function (from, ...args) {
    const recovery = from === lock || (method === 'unlinkSync' && dirname(from) === lock);
    if (recovery) pause('before-recovery');
    try {
      return original(from, ...args);
    } finally {
      if (recovery) pause('after-recovery');
    }
  };
}
syncBuiltinESMExports();
