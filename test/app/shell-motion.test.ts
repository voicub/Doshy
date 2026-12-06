// The new shell (glance strip, mode bar, Tools and Scene sheets, Layers pill and sheet, notices tray, tool rail, palette, skeletons) moves only through the motion tokens or an
// endless loop that Eco turns off. Reduced motion is one blanket rule, and Eco zeroes the tokens (src/app/design-tokens.css, src/core/components/ui/lite.css).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';

const read = (path: string) =>
  readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

const SHELL = [
  'src/app/_shell/glance-strip.css',
  'src/app/_shell/mode-bar.css',
  'src/app/_shell/tools-sheet.css',
  'src/app/_shell/notices-tray.css',
  'src/app/_shell/layers-pill.css',
  'src/app/_shell/layers-sheet.css',
  'src/app/_shell/layers-overlay-tab.css',
  'src/app/_shell/tool-rail.css',
  'src/app/_shell/rail-context.css',
  'src/app/_shell/scene-popover.css',
  'src/core/components/ui/notice.css',
  'src/core/components/ui/tabs.css',
  'src/core/components/ui/sheet.css',
  'src/core/components/ui/palette.css',
  'src/core/components/ui/skeleton.css',
  'src/core/components/ui/compact-chrome.css',
];
/** Endless loops that carry information (waiting dots): they stay on Eco, and reduced motion still stops them (one iteration). */
const LOOPS_THAT_STAY = new Set(['blink']);

const LITE = read('src/core/components/ui/lite.css');
const GLOBALS = read('src/app/globals.css');

type Rule = { selector: string; body: string };
const rulesOf = (css: string): Rule[] =>
  [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
    selector: m[1].trim().replace(/\s+/g, ' '),
    body: m[2],
  }));

/** Selectors that Eco (`html[data-lite]`) or the file itself (reduced motion) gives `animation: none`. */
const stopped = (own: Rule[]) =>
  [...rulesOf(LITE), ...own].filter((r) => /animation:\s*none/.test(r.body)).map((r) => r.selector);

test('reduced motion shortens every animation and transition to one frame', () => {
  assert.match(
    GLOBALS,
    /@media \(prefers-reduced-motion: reduce\)\s*\{\s*\*,\s*\*::before,\s*\*::after\s*\{[^}]*animation-duration:\s*0\.01ms !important;[^}]*animation-iteration-count:\s*1 !important;[^}]*transition-duration:\s*0\.01ms !important/,
  );
});

for (const file of SHELL)
  test(`${file}: durations come from the motion tokens and every endless loop stops on Eco`, () => {
    const rules = rulesOf(read(file));
    const off = stopped(rules);
    const fails: string[] = [];
    for (const { selector, body } of rules) {
      for (const d of body.matchAll(
        /(?:^|[;\s])(animation|transition)(?:-duration)?\s*:\s*([^;]+)/g,
      )) {
        const value = d[2];
        const infinite = /\binfinite\b/.test(value);
        const literal = /(?<![\w-])\d*\.?\d+m?s\b/.test(value.replace(/var\([^)]*\)/g, ''));
        if (infinite) {
          const name = value.trim().split(/\s+/)[0];
          const last = selector
            .split(',')
            .map((s) => s.trim().split(' ').slice(-1)[0])
            .map((s) => s.replace(/^html\[data-lite\]/, ''));
          const covered =
            LOOPS_THAT_STAY.has(name) || last.every((s) => off.some((o) => o.includes(s)));
          if (!covered) fails.push(`${selector}: endless ${name} is not stopped on Eco`);
        } else if (literal && d[1] !== 'animation-name')
          fails.push(`${selector}: "${value.trim()}" is a fixed duration, use var(--dur-1|2|3)`);
      }
    }
    assert.deepEqual(fails, [], file);
  });
