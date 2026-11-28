// Exclusive lock for the codemods: `mkdir .arch-lock` is atomic, so two agents never interleave. Waits up to 5 minutes.
import { mkdirSync, rmSync, writeFileSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const LOCK = path.resolve('.arch-lock');
const WAIT_MS = 5 * 60 * 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function stale() {
  try {
    const pid = Number(readFileSync(path.join(LOCK, 'pid'), 'utf8'));
    process.kill(pid, 0);
    return false;
  } catch (e) {
    if (e.code === 'EPERM') return false;
    try {
      return Date.now() - statSync(LOCK).mtimeMs > 60_000; // a dead owner (or none written): steal after a minute
    } catch {
      return true;
    }
  }
}

export async function withLock(fn) {
  const started = Date.now();
  for (;;) {
    try {
      mkdirSync(LOCK);
      break;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      if (stale()) rmSync(LOCK, { recursive: true, force: true });
      else if (Date.now() - started > WAIT_MS)
        throw new Error('arch lock: waited 5 minutes for another agent, giving up');
      else await sleep(500);
    }
  }
  writeFileSync(path.join(LOCK, 'pid'), String(process.pid));
  const release = () => rmSync(LOCK, { recursive: true, force: true });
  const onSignal = () => {
    release();
    process.exit(130);
  };
  process.on('exit', release);
  process.on('SIGINT', onSignal);
  process.on('SIGTERM', onSignal);
  try {
    return await fn();
  } finally {
    release();
  }
}
