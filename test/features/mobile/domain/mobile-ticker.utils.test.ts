import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Anomaly } from '@/features/anomaly/domain/anomaly.model';
import {
  agoWords,
  alertPlan,
  homeAlerts,
  plainText,
  tickerItems,
} from '@/features/mobile/domain/mobile-ticker.utils';

const NOW = Date.parse('2026-01-01T12:00:00Z');
const st = (
  id: string,
  state: string,
  attributes: HAState['attributes'] = {},
  changed?: string,
): HAState => ({
  entity_id: id,
  state,
  attributes,
  last_changed: changed,
});
const states = (...l: HAState[]) => Object.fromEntries(l.map((s) => [s.entity_id, s]));

test('a leak sensor nobody drew on a plan still raises an alert', () => {
  const s = states(
    st('binary_sensor.kitchen_leak', 'on', {
      device_class: 'moisture',
      friendly_name: 'Kitchen leak',
    }),
    st('binary_sensor.hall_motion', 'on', { device_class: 'motion' }),
    st('sensor.t', '20'),
  );
  const alerts = homeAlerts(null, s, NOW);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].title, 'Water leak');
  assert.equal(alerts[0].severity, 'critical');
});

test('a door open for under 15 minutes is quiet, for longer it is a warning', () => {
  const recent = states(
    st('binary_sensor.door', 'on', { device_class: 'door' }, '2026-01-01T11:55:00Z'),
  );
  const old = states(
    st('binary_sensor.door', 'on', { device_class: 'door' }, '2026-01-01T11:00:00Z'),
  );
  assert.equal(homeAlerts(null, recent, NOW).length, 0);
  assert.equal(homeAlerts(null, old, NOW)[0].title, 'Door left open');
});

test('the alert plan keeps the real plan and adds the sensors', () => {
  const plan = { walls: [], openings: [], rooms: [], items: [] };
  const p = alertPlan(plan, states(st('binary_sensor.a', 'off'), st('light.b', 'on')));
  assert.equal(p.items.length, 1);
  assert.equal(p.items[0].entity, 'binary_sensor.a');
  assert.equal(alertPlan(null, {}).items.length, 0);
});

test('markdown becomes one plain line', () => {
  assert.equal(
    plainText('## Update\n**New** [version](http://x) is `ready`'),
    'Update New version is ready',
  );
});

const anomaly = (id: string, severity: Anomaly['severity'], since: number): Anomaly => ({
  id,
  rule: 'x' as Anomaly['rule'],
  entity: 'sensor.s',
  name: 'S',
  severity,
  title: 'Odd',
  message: 'Odd reading',
  hints: [],
  since,
  teachable: false,
  ratio: 1,
});

test('the feed is serious first, newest first, deduplicated and capped', () => {
  const s = states(
    st('binary_sensor.smoke', 'on', { device_class: 'smoke' }, '2026-01-01T11:00:00Z'),
  );
  const items = tickerItems({
    alerts: homeAlerts(null, s, NOW),
    notes: [
      { id: 'n1', title: 'Hi', message: 'old', created_at: '2026-01-01T08:00:00Z' },
      { id: 'n2', title: 'Newer', message: 'new', created_at: '2026-01-01T10:00:00Z' },
    ],
    anomalies: [
      anomaly('a1', 'warning', NOW - 1000),
      anomaly('a1', 'warning', NOW - 1000),
      anomaly('a2', 'notice', NOW),
    ],
    want: { alerts: true, notes: true, anomalies: true },
    max: 4,
  });
  assert.deepEqual(
    items.map((i) => i.id),
    ['alert:smoke:binary_sensor.smoke', 'anomaly:a1', 'anomaly:a2', 'note:n2'],
  );
  assert.equal(items.length, 4);
});

test('a source that is switched off is left out', () => {
  const items = tickerItems({
    alerts: [],
    notes: [{ id: 'n1', title: 'Hi', message: 'x', created_at: '' }],
    anomalies: [anomaly('a1', 'warning', 1)],
    want: { alerts: true, notes: false, anomalies: false },
    max: 5,
  });
  assert.equal(items.length, 0);
});

test('times read as plain words', () => {
  assert.equal(agoWords(NOW - 10_000, NOW), 'just now');
  assert.equal(agoWords(NOW - 5 * 60_000, NOW), '5 min ago');
  assert.equal(agoWords(NOW - 3 * 3_600_000, NOW), '3 h ago');
  assert.equal(agoWords(NOW - 86_400_000, NOW), '1 day ago');
  assert.equal(agoWords(0, NOW), '');
});
