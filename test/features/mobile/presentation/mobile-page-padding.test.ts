// The dashboard's "Page padding" (`style.padding`, `--mv-page`) once had no visible effect: two stylesheets both set `.mv-scroll { padding }` at the same specificity, so the
// bundle order decided, and on a wide screen `.mv-scroll > * { max-width; margin: auto }` swallowed whatever was left. These checks read the stylesheets as text, so they do not
// depend on the order a bundler concatenates them in: the padding of the scroll area has ONE owner, it is driven by `--mv-page`, and nothing re-centres the page's children.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'vitest';
import {
  STYLE_LIMITS,
  cleanMobileStyle,
  cssVarsOf,
} from '@/features/mobile/domain/mobile-dashboard.model';
import { styleVars } from '@/features/mobile/domain/mobile-layout.utils';

const DIR = new URL('../../../../src/features/mobile/presentation/', import.meta.url);

type Rule = { file: string; selector: string; body: string };
const rules: Rule[] = [];
for (const file of readdirSync(DIR).filter((f) => f.endsWith('.css'))) {
  const css = readFileSync(new URL(file, DIR), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  // the innermost `selector { declarations }` blocks, also the ones inside @media
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g))
    rules.push({ file, selector: m[1].trim().replace(/\s+/g, ' '), body: m[2] });
}

/** A rule whose subject (the last compound of a selector in its list) is the scroll area itself. */
const SCROLL_SUBJECT = /\.mv-scroll(?:\[[^\]]*\]|:[\w-]+(?:\([^)]*\))?)*$/;

test('the scroll area padding is declared by exactly one rule, driven by --mv-page', () => {
  const owners = rules.filter(
    (r) =>
      r.selector.split(',').some((s) => SCROLL_SUBJECT.test(s.trim())) &&
      /(^|[;\s])padding(-[a-z]+)?\s*:/.test(r.body),
  );
  assert.equal(
    owners.length,
    1,
    `padding on .mv-scroll must have one owner, found: ${owners.map((o) => `${o.file} "${o.selector}"`).join(', ')}`,
  );
  const [owner] = owners;
  assert.equal(owner.file, 'mobile.css');
  assert.match(owner.body, /--mv-page/);
});

test('nothing re-centres or re-pads the direct children of the scroll area', () => {
  for (const r of rules) {
    if (!/\.mv-scroll\s*>/.test(r.selector)) continue;
    assert.doesNotMatch(
      r.body,
      /(max-width|margin-(left|right|inline)|padding)\s*:/,
      `${r.file} "${r.selector}" would swallow the page padding`,
    );
  }
});

test('the header and the nav share the page gutter instead of fixed insets', () => {
  const head = rules.find((r) => r.file === 'mobile.css' && r.selector === '.mv-head');
  assert.ok(head);
  assert.match(head.body, /--mv-side/);
});

test('the page padding reaches the root as --mv-page, 0 to 40 px, in every density', () => {
  assert.equal(STYLE_LIMITS.padding, 40);
  for (const [raw, px] of [
    [0, 0],
    [13, 13],
    [40, 40],
    [99, 40],
    [-5, 0],
  ] as const) {
    const style = cleanMobileStyle({ padding: raw });
    assert.equal(style.padding, px);
    assert.equal(cssVarsOf(style)['--mv-page'], `${px}px`);
    assert.equal(styleVars(style, 'comfortable')['--mv-page'], `${px}px`);
    assert.equal(
      styleVars(style, 'compact')['--mv-page'],
      `${px}px`,
      'compact density keeps the page padding',
    );
  }
});
