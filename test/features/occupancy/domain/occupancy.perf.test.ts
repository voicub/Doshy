import { test } from 'vitest';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import assert from 'node:assert/strict';
import { computeOccupancy } from '@/features/occupancy/domain/occupancy.utils';
import {
  MIN,
  ago,
  input,
  item,
  plan,
  person,
  room,
  st,
} from '@test/features/occupancy/occupancy.fixture';

test('a 25 room house with 2000 entities and 10 people is fused in a few milliseconds', () => {
  const rooms = Array.from({ length: 25 }, (_, i) =>
    room(`r${i}`, `Room ${i}`, (i % 5) * 5, Math.floor(i / 5) * 4, 5, 4, { areas: [`area${i}`] }),
  );
  const states: Record<string, HAState> = {};
  const entityArea: Record<string, string | null> = {};
  for (let i = 0; i < 2000; i++) {
    const id = i % 7 === 0 ? `binary_sensor.motion_${i}` : `sensor.value_${i}`;
    states[id] = st(
      id,
      i % 7 === 0 ? 'on' : String(i),
      ago(MIN),
      i % 7 === 0 ? { device_class: 'motion' } : {},
    );
    entityArea[id] = `area${i % 25}`;
  }
  const items = rooms.map((r, i) =>
    item(`s${i}`, 'sn_ceiling_presence', r.x + 2, r.y + 2, {
      entity: `binary_sensor.motion_${(i % 285) * 7}`,
    }),
  );
  const people = Array.from({ length: 10 }, (_, i) =>
    person(`person.p${i}`, `P${i}`, {
      roomId: `r${i}`,
      roomName: `Room ${i}`,
      source: 'sensor',
      sensor: `sensor.value_${i * 3 + 1}`,
    }),
  );
  const run = () =>
    computeOccupancy(
      input({ plan: plan({ rooms, items }), states, entityArea, resolutions: people }),
    );
  run(); // warm up
  const t0 = performance.now();
  for (let i = 0; i < 10; i++) run();
  const per = (performance.now() - t0) / 10;
  const out = run();
  assert.ok(out.occupants.length >= 10);
  assert.ok(per < 50, `one pass took ${per.toFixed(1)} ms`);
});
