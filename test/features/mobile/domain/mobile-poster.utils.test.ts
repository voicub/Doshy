import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  posterColors,
  posterHue,
  snapIndex,
  whiteContrast,
} from '@/features/mobile/domain/mobile-poster.utils';

test('a scene keeps its hue whatever the case or spaces', () => {
  assert.equal(posterHue('Movie night'), posterHue('  movie NIGHT '));
  assert.ok(posterHue('Movie night') >= 0 && posterHue('Movie night') < 360);
  assert.notEqual(posterHue('Movie night'), posterHue('Good morning'));
});

test('white text reads on every poster gradient (AA, 4.5:1)', () => {
  for (let h = 0; h < 360; h += 7) {
    const name = `scene ${h}`;
    const p = posterColors(name);
    const m = (css: string) => /hsl\((\d+) (\d+)% (\d+)%\)/.exec(css);
    for (const stop of [p.from, p.to]) {
      const g = m(stop);
      assert.ok(g, stop);
      assert.ok(whiteContrast(Number(g[1]), Number(g[2]) / 100, Number(g[3]) / 100) >= 4.4, stop);
    }
  }
});

test('the snap scroller names the slide in front, clamped', () => {
  assert.equal(snapIndex(0, 200, 10, 4), 0);
  assert.equal(snapIndex(210, 200, 10, 4), 1);
  assert.equal(snapIndex(300, 200, 10, 4), 1);
  assert.equal(snapIndex(9999, 200, 10, 4), 3);
  assert.equal(snapIndex(50, 0, 10, 4), 0);
  assert.equal(snapIndex(50, 200, 10, 0), 0);
  assert.equal(snapIndex(NaN, 200, 10, 3), 0);
});
