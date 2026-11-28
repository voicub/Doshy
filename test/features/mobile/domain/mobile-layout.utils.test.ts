import assert from 'node:assert/strict';
import { test } from 'vitest';
import { DEFAULT_STYLE } from '@/features/mobile/domain/mobile-dashboard.model';
import {
  kioskIdle,
  lockAxis,
  neighbour,
  parseKiosk,
  pickTab,
  splitColumns,
  splitWindow,
  styleVars,
  swipeStep,
} from '@/features/mobile/domain/mobile-layout.utils';

const tabs = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id }));

test('pickTab: address, then remembered, then first; stale ids are skipped', () => {
  assert.equal(pickTab(tabs, 'c', 'b'), 'c');
  assert.equal(pickTab(tabs, 'zzz', 'b'), 'b');
  assert.equal(pickTab(tabs, null, 'gone'), 'a');
  assert.equal(pickTab([], 'a', 'b'), '');
});

test('splitColumns: tabs unless the layout is split and the screen is wide', () => {
  assert.equal(splitColumns('tabs', 1600, 5), 1);
  assert.equal(splitColumns('split', 999, 5), 1);
  assert.equal(splitColumns('split', 1000, 5), 3);
  assert.equal(splitColumns('split', 1440, 2), 2);
  assert.equal(splitColumns('split', 1440, 1), 1);
});

test('splitWindow: neighbours from the active tab, pulled back at the end', () => {
  assert.deepEqual(
    splitWindow(tabs, 'b', 3).map((t) => t.id),
    ['b', 'c', 'd'],
  );
  assert.deepEqual(
    splitWindow(tabs, 'e', 3).map((t) => t.id),
    ['c', 'd', 'e'],
  );
  assert.deepEqual(
    splitWindow(tabs, 'nope', 3).map((t) => t.id),
    ['a', 'b', 'c'],
  );
  assert.deepEqual(
    splitWindow(tabs, 'c', 1).map((t) => t.id),
    ['c'],
  );
  assert.deepEqual(
    splitWindow(tabs.slice(0, 2), 'b', 3).map((t) => t.id),
    ['a', 'b'],
  );
});

test('neighbour: null at both ends and for an unknown tab', () => {
  assert.equal(neighbour(tabs, 'a', -1), null);
  assert.equal(neighbour(tabs, 'e', 1), null);
  assert.equal(neighbour(tabs, 'b', 1), 'c');
  assert.equal(neighbour(tabs, 'x', 1), null);
});

test('lockAxis: waits for the slop, vertical wins ties, sideways must clearly lead', () => {
  assert.equal(lockAxis(4, 3), null);
  assert.equal(lockAxis(30, 5), 'x');
  assert.equal(lockAxis(30, 28), 'y');
  assert.equal(lockAxis(2, 40), 'y');
});

test('swipeStep: distance or speed turns the page, left goes to the next tab', () => {
  assert.equal(swipeStep(-80, 400), 1);
  assert.equal(swipeStep(80, 400), -1);
  assert.equal(swipeStep(-30, 400), 0);
  assert.equal(swipeStep(-30, 40), 1); // a quick flick
  assert.equal(swipeStep(-5, 1), 0); // a tap is not a flick
});

test('kioskIdle and parseKiosk', () => {
  assert.equal(kioskIdle(0, 299_999, 5), false);
  assert.equal(kioskIdle(0, 300_000, 5), true);
  assert.equal(kioskIdle(0, 1e9, 0), false);
  assert.deepEqual(parseKiosk('?kiosk=1'), { kiosk: true, idle: 5 });
  assert.deepEqual(parseKiosk('?kiosk=1&idle=2'), { kiosk: true, idle: 2 });
  assert.deepEqual(parseKiosk('?kiosk=1&idle=999'), { kiosk: true, idle: 5 });
  assert.deepEqual(parseKiosk('?idle=2'), { kiosk: false, idle: 2 });
});

test("styleVars: the style's variables, compact density tightens gap and card padding", () => {
  assert.equal(styleVars(DEFAULT_STYLE, 'comfortable')['--mv-gap'], '10px');
  const tight = styleVars({ ...DEFAULT_STYLE, gap: 20, cardPad: 20 }, 'compact');
  assert.equal(tight['--mv-gap'], '13px');
  assert.equal(tight['--mv-pad'], '13px');
  assert.equal(tight['--mv-page'], '12px');
});
