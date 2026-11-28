#!/usr/bin/env node
// Style rules ESLint cannot see: no em or en dashes, no emojis, no ".ts" extension in an import. Part of `npm test`.
//   node scripts/arch/check-style.mjs [--fix-dashes] [paths...]
// Scope: src, test, scripts, docs and the root markdown files (custom_components and doshy are the Home Assistant
// packaging, public is static). The block between "BEGIN:nextjs-agent-rules" and "END:nextjs-agent-rules" in AGENTS.md
// is written by `next dev` and is exempt, and so is any line that carries `check-style:ignore` (sample text in tests).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const SCOPE = /^(src|test|scripts|docs)\/|^[A-Z]+\.md$/;
const EXT = /\.(ts|tsx|mjs|css|md|json)$/;
const SKIP = /(^|\/)(package-lock\.json)$|^docs\/cars-reference\//;
const DASH = /[\u2013\u2014]/g;
const EMOJI = /[\p{Emoji_Presentation}\u{FE0F}\u{20E3}\u{1F000}-\u{1FAFF}]/gu;
const TS_IMPORT =
  /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*|\bvi\.(?:mock|doMock|importActual)\s*\(\s*)(['"])([^'"\n]+\.tsx?)\1/g;

export function problemsIn(file, text) {
  const out = [];
  let skipping = false;
  text.split('\n').forEach((line, i) => {
    if (line.includes('check-style:ignore')) return;
    if (line.includes('BEGIN:nextjs-agent-rules')) skipping = true;
    if (!skipping) {
      for (const m of line.matchAll(DASH))
        out.push([i + 1, m.index + 1, 'em or en dash: use "-", ":" or reword']);
      for (const m of line.matchAll(EMOJI))
        out.push([i + 1, m.index + 1, 'emoji: write the word or use an escape']);
      if (/\.(ts|tsx|mjs)$/.test(file)) {
        for (const m of line.matchAll(TS_IMPORT)) {
          if (!m[2].endsWith('.d.ts'))
            out.push([i + 1, m.index + 1, `import without the file extension: "${m[2]}"`]);
        }
      }
    }
    if (line.includes('END:nextjs-agent-rules')) skipping = false;
  });
  return out;
}

function listFiles(args) {
  if (args.length) return args;
  const raw = execFileSync('git', ['ls-files', '-z', '-co', '--exclude-standard'], {
    encoding: 'utf8',
    maxBuffer: 1 << 26,
  });
  return raw.split('\0').filter((f) => f && SCOPE.test(f) && EXT.test(f) && !SKIP.test(f));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const files = listFiles(process.argv.slice(2).filter((a) => !a.startsWith('--')));
  let bad = 0;
  for (const file of files) {
    let text;
    try {
      text = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    for (const [line, col, msg] of problemsIn(file, text)) {
      bad++;
      console.error(`${file}:${line}:${col}  ${msg}`);
    }
  }
  if (bad) {
    console.error(`\ncheck-style: ${bad} problem(s)`);
    process.exit(1);
  }
  console.log(`check-style: ${files.length} files clean`);
}
