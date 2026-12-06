// Turbopack loader (next.config.ts, production browser build only): every Phosphor icon file carries six drawings (thin, light, regular, bold, fill, duotone),
// and Doshy uses regular, bold, fill and duotone. This drops the thin and light entries of an icon's weight map, a third of the package's bytes in the bundle.
// An icon file it does not recognise is returned unchanged. test/scripts is not a Vitest folder: scripts/build/phosphor-weights.loader.test.mjs runs under `npm test`.
const UNUSED = /^ {4}"(thin|light)",$/;
const ENTRY_END = /^ {2}\],?$/;

module.exports = function dropUnusedWeights(source) {
  const lines = source.split('\n');
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    if (lines[i] === '  [' && UNUSED.test(lines[i + 1] ?? '')) {
      while (i < lines.length && !ENTRY_END.test(lines[i])) i++; // the entry's closing line is skipped with it (the last entry has no comma)
      continue;
    }
    out.push(lines[i]);
  }
  return out.join('\n');
};
