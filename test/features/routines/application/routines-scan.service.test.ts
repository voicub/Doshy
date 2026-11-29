import { describe, expect, it } from 'vitest';
import { PLAN, STATES } from '@test/features/scenes/domain/scene.fixture';
import {
  DAY_MS,
  ZONE,
  anchor,
  changes,
  daysBefore,
  merge,
  noon,
} from '@test/features/routines/domain/routines.utils.fixture';
import { FakeRoutinesClient } from '@test/features/routines/data/routines.http.repository.fake';
import {
  RoutinesScanService,
  SCAN_DAYS,
} from '@/features/routines/application/routines-scan.service';
import { routinePlan } from '@/features/routines/domain/routines-plan.utils';
import type { ChangeEvent } from '@/features/routines/domain/routines-wire.utils';

const TODAY = '2026-11-20';
const NOW = noon(TODAY);
const LIGHT = 'light.kitchen_ceiling';
const plan = routinePlan(PLAN, STATES);
const JITTER = [-4, 0, 3, 5, -2, 1, 0]; // minutes: a habit is never to the second, and the detector wants a spread

/** `days` days of the kitchen light going on at 18:00 and off at 23:10, plus the sensor that gives the history its start. */
function wireOf(days: number, covers: [] | null = []) {
  const from = NOW - (SCAN_DAYS + 2) * DAY_MS;
  const span = daysBefore(TODAY, days);
  const light: ChangeEvent[] = merge(
    changes(span, '18:00', 'on'),
    changes(span, '23:10', 'off', JITTER),
  );
  return {
    from,
    to: NOW,
    days: SCAN_DAYS,
    zone: ZONE,
    lat: 44.43,
    lon: 26.1,
    entities: { 'binary_sensor.anchor': anchor(NOW - days * DAY_MS, NOW), [LIGHT]: light },
    covers,
  };
}

function setup(wire = wireOf(21)) {
  const client = new FakeRoutinesClient();
  client.wire = wire;
  return { client, service: new RoutinesScanService(client) };
}

describe('RoutinesScanService', () => {
  it('says so and asks nothing when the plan has no devices linked', async () => {
    const { client, service } = setup();
    const scan = await service.scan({ devices: new Map(), entities: [], links: [] }, STATES, {
      fresh: false,
    });
    expect(scan.suggestions).toEqual([]);
    expect(scan.notes).toEqual([
      'No lights, curtains, thermostats or other devices are linked in this plan yet.',
    ]);
    expect(client.callsTo('load')).toHaveLength(0);
  });

  it('asks the client for the plan entities over SCAN_DAYS and passes fresh on', async () => {
    const { client, service } = setup();
    await service.scan(plan, STATES, { fresh: true, now: NOW });
    expect(client.callsTo('load')[0].args).toEqual([plan.entities, SCAN_DAYS, true]);
  });

  it('finds the nightly switch-off of the light without notes', async () => {
    const { service } = setup();
    const scan = await service.scan(plan, STATES, { fresh: false, now: NOW });
    expect(scan.notes).toEqual([]);
    expect(scan.scannedAt).toBe(NOW);
    expect(scan.suggestions.map((s) => [s.entity, s.kind])).toEqual([[LIGHT, 'routine']]);
  });

  it('says there is too little history when there is almost none', async () => {
    const { service } = setup(wireOf(2));
    const scan = await service.scan(plan, STATES, { fresh: false, now: NOW });
    expect(scan.suggestions).toEqual([]);
    expect(scan.notes).toEqual([
      'Home Assistant has too little history for these devices to see any habits yet. Try again in a few days.',
    ]);
  });

  it('says how many days Home Assistant kept when it kept fewer than asked', async () => {
    const { service } = setup(wireOf(10));
    const scan = await service.scan(plan, STATES, { fresh: false, now: NOW });
    expect(scan.notes).toEqual([
      expect.stringMatching(
        /^Home Assistant only kept \d+ days of history, so these ideas rest on \d+ days\.$/,
      ),
    ]);
  });

  it('says the existing automations could not be read when covers is null', async () => {
    const { service } = setup(wireOf(21, null));
    const scan = await service.scan(plan, STATES, { fresh: false, now: NOW });
    expect(scan.notes).toEqual([
      "Doshy could not look at your existing automations (that needs an administrator's token), so an idea may already exist as one.",
    ]);
  });

  it('keeps only ideas Doshy could really make', async () => {
    const { service } = setup();
    const { [LIGHT]: _gone, ...without } = STATES;
    const scan = await service.scan(plan, without, { fresh: false, now: NOW });
    expect(scan.suggestions).toEqual([]);
  });

  it('passes the failure of the client on', async () => {
    const { client, service } = setup();
    client.failNext('load', new Error('Could not read the history: offline'));
    await expect(service.scan(plan, STATES, { fresh: false })).rejects.toThrow('offline');
  });
});
