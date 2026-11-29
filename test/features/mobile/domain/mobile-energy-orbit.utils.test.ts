import assert from 'node:assert/strict';
import { test } from 'vitest';
import { ORBIT_RADIUS, orbitLayout } from '@/features/mobile/domain/mobile-energy-orbit.utils';

test('every orb sits on the circle around the core', () => {
  const l = orbitLayout(['solar', 'grid', 'battery', 'ev']);
  for (const k of ['solar', 'grid', 'battery', 'ev'] as const)
    assert.ok(
      Math.abs(Math.hypot(l.slots[k].x - l.centre.x, l.slots[k].y - l.centre.y) - ORBIT_RADIUS) <
        0.2,
    );
});

test('the first source is at the top and labels go on the outer side', () => {
  const l = orbitLayout(['grid', 'solar']);
  assert.equal(l.slots.solar.x, l.centre.x);
  assert.ok(l.slots.solar.y < l.centre.y);
  assert.equal(l.slots.solar.label, 'above');
  assert.equal(l.slots.grid.label, 'below');
});

test('two sources face each other and one source still gets a place', () => {
  const two = orbitLayout(['solar', 'grid']);
  assert.ok(Math.abs(two.slots.solar.y + two.slots.grid.y - 2 * two.centre.y) < 0.2);
  const one = orbitLayout(['grid']);
  assert.ok(one.slots.grid.y < one.centre.y);
});

test('four sources keep the fixed order solar, grid, battery, car clockwise', () => {
  const l = orbitLayout(['ev', 'battery', 'grid', 'solar']);
  assert.ok(l.slots.grid.x > l.centre.x);
  assert.ok(l.slots.battery.y > l.centre.y);
  assert.ok(l.slots.ev.x < l.centre.x);
});
