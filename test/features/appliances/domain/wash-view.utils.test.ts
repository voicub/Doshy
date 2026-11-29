import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  badgeOf,
  glanceOf,
  washColor,
  WASH_COLOR,
} from '@/features/appliances/domain/wash-words.utils';
import { washView } from '@/features/appliances/domain/wash-view.utils';
import { B, real, at, NOW } from './wash.fixture';

test("the real finished machine: done, 100 %, not 'laundry inside' (only clean is)", () => {
  const v = washView(real(), B, NOW);
  assert.equal(v.state, 'finished');
  assert.equal(v.phase, 'done');
  assert.equal(v.running, false);
  assert.equal(v.inCycle, false);
  assert.equal(v.loadInside, false);
  assert.equal(v.progress, 100);
  assert.equal(v.program, undefined, "'off' is no program");
  assert.equal(v.phaseName, undefined);
  assert.equal(v.remainingMin, undefined);
  assert.equal(v.readyAt, undefined);
  assert.equal(v.powerW, 0);
  assert.equal(v.cycleCount, 1);
  assert.equal(v.energyKwh, 0.046);
  assert.equal(v.suggestions, 3);
  assert.equal(v.maintenanceDue, false);
  assert.equal(v.lastCycle, undefined, 'all last-cycle readings are unknown');
  assert.equal(v.finishedAt, Date.parse('2026-11-22T17:16:13.403929+00:00'));
  assert.deepEqual(v.programs, [], 'the real select carried no options attribute yet');
  assert.equal(v.selectedProgram, 'auto_detect');
  assert.deepEqual(v.controls, {
    pause: undefined,
    resume: undefined,
    forceEnd: `button.${B}_force_end_cycle`,
    markUnloaded: undefined,
    program: `select.${B}_cycle_program`,
  });
  assert.equal(
    glanceOf(v, `sensor.${B}_state`),
    undefined,
    'a finished, emptied machine is no news',
  );
});

test('running: 45 %, 32 min left, program and phase, expected finish, power', () => {
  const s = real({
    [`sensor.${B}_state`]: 'running',
    [`sensor.${B}_program`]: 'Cotton 40',
    [`sensor.${B}_current_phase`]: 'Rinse',
    [`sensor.${B}_time_remaining`]: '32',
    [`sensor.${B}_progress`]: '45',
    [`sensor.${B}_elapsed_time`]: '26',
    [`sensor.${B}_total_duration`]: '58',
    [`sensor.${B}_current_power`]: '412.5',
    [`binary_sensor.${B}_running`]: 'on',
    [`button.${B}_pause_cycle`]: 'unknown',
  });
  const v = washView(s, B, NOW);
  assert.equal(v.phase, 'running');
  assert.equal(v.running, true);
  assert.equal(v.inCycle, true);
  assert.equal(v.program, 'Cotton 40');
  assert.equal(v.phaseName, 'Rinse');
  assert.equal(v.progress, 45);
  assert.equal(v.remainingMin, 32);
  assert.equal(v.elapsedMin, 26);
  assert.equal(v.totalMin, 58);
  assert.equal(v.powerW, 412.5);
  assert.equal(v.readyAt, NOW + 32 * 60_000);
  assert.equal(v.finishedAt, undefined);
  assert.equal(v.controls.pause, `button.${B}_pause_cycle`);
  assert.equal(v.controls.resume, undefined);
  assert.deepEqual(
    [badgeOf(v).tone, badgeOf(v).pct, badgeOf(v).attention, badgeOf(v).calm],
    ['run', 45, false, false],
  );
  assert.equal(washColor(v), WASH_COLOR.run);
});

test('paused and paused by you: amber, the drum does not turn, the cycle is still under way', () => {
  for (const state of ['paused', 'user_paused'] as const) {
    const v = at(state, {
      [`sensor.${B}_progress`]: '60',
      [`sensor.${B}_time_remaining`]: '20',
      [`button.${B}_resume_cycle`]: 'unknown',
    });
    assert.equal(v.phase, 'paused');
    assert.equal(v.running, false);
    assert.equal(v.inCycle, true);
    assert.equal(v.readyAt, undefined, 'no finish time while paused');
    assert.equal(v.controls.resume, `button.${B}_resume_cycle`);
    assert.equal(badgeOf(v).tone, 'paused');
    assert.equal(washColor(v), WASH_COLOR.paused);
  }
});

test('starting, ending and waiting for a start time', () => {
  const start = at('starting');
  assert.equal(start.running, true);
  const end = at('ending', { [`sensor.${B}_progress`]: '98' });
  assert.equal(end.phase, 'running');
  assert.equal(end.running, false, 'the drum rests while it waits to call the end');
  assert.equal(end.inCycle, true);
  const wait = at('delay_wait');
  assert.equal(wait.phase, 'waiting');
  assert.equal(badgeOf(wait).tone, 'paused');
  assert.equal(wait.running, false);
});

test('the last cycle and totals: duration, energy, cost with its currency, start time', () => {
  const v = at('finished', {
    [`sensor.${B}_last_cycle_duration`]: '58',
    [`sensor.${B}_last_cycle_energy`]: '0.87',
    [`sensor.${B}_last_cycle_cost`]: '0.65',
    [`sensor.${B}_last_cycle_start`]: '2026-11-22T15:10:00+00:00',
  });
  assert.deepEqual(v.lastCycle, {
    minutes: 58,
    kwh: 0.87,
    cost: 0.65,
    currency: 'RON',
    startedAt: Date.parse('2026-11-22T15:10:00+00:00'),
  });
  const partial = at('finished', { [`sensor.${B}_last_cycle_energy`]: '0.5' });
  assert.deepEqual(partial.lastCycle, { kwh: 0.5 });
});

test('maintenance, programs and the program select (options only when the entity lists them)', () => {
  const s = real({
    [`binary_sensor.${B}_maintenance_due`]: 'on',
    [`select.${B}_cycle_program`]: 'Cotton 40',
  });
  s[`select.${B}_cycle_program`] = {
    ...s[`select.${B}_cycle_program`],
    attributes: { options: ['auto_detect', 'Cotton 40', 'Eco 50', 3 as unknown as string] },
  };
  const v = washView(s, B, NOW);
  assert.equal(v.maintenanceDue, true);
  assert.deepEqual(v.programs, ['auto_detect', 'Cotton 40', 'Eco 50']);
  assert.equal(v.selectedProgram, 'Cotton 40');
  s[`select.${B}_cycle_program`] = { ...s[`select.${B}_cycle_program`], state: 'unavailable' };
  assert.equal(washView(s, B, NOW).controls.program, undefined);
  assert.equal(washView(s, B, NOW).selectedProgram, undefined);
});

test('progress is clamped and a missing time left leaves the badge without one', () => {
  assert.equal(at('running', { [`sensor.${B}_progress`]: '130' }).progress, 100);
  assert.equal(at('running', { [`sensor.${B}_progress`]: '-4' }).progress, 0);
  const noTime = at('running', { [`sensor.${B}_progress`]: '30' });
  assert.equal(noTime.remainingMin, undefined);
});
