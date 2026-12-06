// The Notices tray sits under the strip: a chip that only counts quiet notices must not cover the header of a popover or sheet, and a shown row pushes them down by `--alert-h`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';

const css = (path: string) =>
  readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

test('a chip-only tray is hidden while a popover or a sheet is open', () => {
  const tray = css('src/app/_shell/notices-tray.css');
  assert.match(
    tray,
    /\.app:has\(\.chrome :is\(\.tools-pop, \.scene-pop\)\) \.ntr:has\(> \.ntr-stack\[data-chip-only\]\)/,
  );
  assert.match(tray, /\.csheet, \.hud:is\(\.drawer, \.inspector, \.flow-panel, \.sheet\)/);
});

test('popovers and sheets start below the notice row of the tray', () => {
  for (const file of [
    'src/app/_shell/tools-sheet.css',
    'src/app/_shell/scene-popover.css',
    'src/core/components/ui/sheet.css',
    'src/core/components/ui/compact-chrome.css',
  ])
    assert.match(css(file), /var\(--alert-h, 0px\)/, file);
});
