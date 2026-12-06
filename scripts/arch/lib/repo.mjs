import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

/** Repo-relative paths of every file git knows (tracked or new, not ignored). */
export function listFiles(cwd = process.cwd()) {
  const raw = execFileSync('git', ['ls-files', '-z', '-co', '--exclude-standard'], {
    encoding: 'utf8',
    maxBuffer: 1 << 28,
    cwd,
  });
  return raw.split('\0').filter(Boolean);
}

export const isCode = (f) => /\.(ts|tsx|mjs|js)$/.test(f) && /^(src|test|scripts)\//.test(f);
export const isCss = (f) => f.endsWith('.css') && f.startsWith('src/');
export const isText = (f) =>
  /\.(ts|tsx|mjs|js|css|md)$/.test(f) &&
  (/^(src|test|scripts|docs)\//.test(f) || /^[A-Z]+\.md$/.test(f));

export function read(f) {
  return readFileSync(f, 'utf8');
}
