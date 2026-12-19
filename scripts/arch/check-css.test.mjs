// Tests of the CSS ratchet (check-css.mjs): the counting rules, the comparison and the lower-only update.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compare, lowered, measureCss } from './check-css.mjs';

const count = (text, path = 'src/a.css') => measureCss([{ path, text }]).total;

test('numeric font sizes count, tokens and keywords do not', () => {
  const t = count(
    '.a{font-size:12px}.b{font-size: .75rem}.c{font-size:var(--fs-md)}.d{font-size:inherit}.e{font-size:clamp(11px,2vw,14px)}',
  );
  assert.equal(t.fontSizePx, 3);
});

test('the font shorthand counts when it carries a numeric size', () => {
  const t = count(
    '.a{font:500 10.5px/1 var(--font-data)}.b{font:inherit}.c{font:400 var(--fs-sm)/1.4 var(--sans)}',
  );
  assert.equal(t.fontShorthandPx, 1);
  assert.equal(t.fontSizePx, 0);
});

test('radius counts distinct numeric values over every corner and the shorthand, not tokens, 0 or percentages', () => {
  const t = count(
    '.a{border-radius:4px}.b{border-radius:4px 8px 0 0}.c{border-top-left-radius:14px}.d{border-radius:var(--r-md)}.e{border-radius:50%}.f{border-radius:0}',
  );
  assert.equal(t.radiusValues, 3); // 4, 8, 14
  assert.equal(t.radiusPx, 3);
});

test('z-index counts a number, not a variable or a negative', () => {
  const t = count('.a{z-index:5}.b{z-index:var(--z-hud)}.c{z-index:-1}.d{z-index:0}');
  assert.equal(t.zIndexNumeric, 2);
});

test('hex literals count in values only, never in selectors, url fragments or theme files', () => {
  const css = '#add .x{color:#fff;background:#12345678}.y{fill:url(#abc);stroke:#abcd}';
  assert.equal(count(css).hexLiterals, 3);
  assert.equal(count(css, 'src/app/theme-tokens.css').hexLiterals, 0);
  assert.equal(count(css, 'src/app/design-tokens.css').hexLiterals, 0);
});

test('the retired --mono token counts whether it is used or defined', () => {
  const t = count(
    '.a{font-family:var(--mono)}.b{--mono:var(--font-ui)}.c{font-family:var(--font-data)}.d{font:500 11px/1 var(--mono, monospace)}',
  );
  assert.equal(t.monoToken, 3);
});

test('comments and nested at-rules are handled', () => {
  const t = count('/* font-size: 9px; z-index: 3 */ @media (x){.a{font-size:9px;z-index:2}}');
  assert.equal(t.fontSizePx, 1);
  assert.equal(t.zIndexNumeric, 1);
});

test('compare reports up, down and same', () => {
  const rows = compare({ fontSizePx: 5, radiusValues: 2 }, { fontSizePx: 4, radiusValues: 3 });
  assert.equal(rows.find((r) => r.metric === 'fontSizePx').status, 'up');
  assert.equal(rows.find((r) => r.metric === 'radiusValues').status, 'down');
});

test('an update never raises a baseline', () => {
  const next = lowered({ fontSizePx: 9, radiusValues: 2 }, { fontSizePx: 4, radiusValues: 3 });
  assert.equal(next.fontSizePx, 4);
  assert.equal(next.radiusValues, 2);
});
