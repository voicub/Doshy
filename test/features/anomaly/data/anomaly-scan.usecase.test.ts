import { afterEach, describe, expect, it, vi } from 'vitest';
import { FakeAnomalyHistoryClient } from './anomaly-history.http.repository.fake';
import { NOW, series, state, statesOf, wire, ZONE } from '@test/features/anomaly/domain/anomaly.utils.fixture';
import { AnomalyScanUseCase } from '@/features/anomaly/data/anomaly-scan.usecase';
import type { Subject } from '@/features/anomaly/domain/anomaly.model';
import type { Watch } from '@/features/anomaly/domain/anomaly.utils';

const sub = (entity: string, kind: Subject['kind'], name: string, unit: string): Subject => ({
  entity,
  kind,
  name,
  unit,
  whole: false,
});
const FREEZER = sub('sensor.freezer_temp', 'freezer', 'Freezer temperature', '°C');
const BATTERY = sub('sensor.door_battery', 'battery', 'Door battery', '%');

const flatBattery = state('sensor.door_battery', '4', { device_class: 'battery', unit_of_measurement: '%' });

const watchOf = (subjects: Subject[], over: Partial<Watch> = {}): Watch => ({
  now: NOW,
  zone: null,
  states: statesOf(flatBattery),
  subjects,
  wire: null,
  tolerance: {},
  ...over,
});

function make(client = new FakeAnomalyHistoryClient()) {
  return { client, useCase: new AnomalyScanUseCase(client) };
}

afterEach(() => vi.restoreAllMocks());

describe('AnomalyScanUseCase.scan', () => {
  it('reads the history of the sensors that have numbers, not of the rest', async () => {
    const { client, useCase } = make();
    const signal = new AbortController().signal;
    await useCase.scan(watchOf([FREEZER, BATTERY]), signal, true);
    expect(client.callsTo('read')).toHaveLength(1);
    expect(client.callsTo('read')[0].args).toEqual([['sensor.freezer_temp'], true, signal]);
  });

  it('judges with the wire it got, in the home zone, and answers it', async () => {
    const { client, useCase } = make();
    client.answer = () => wire({ [FREEZER.entity]: series(() => -18) }, { zone: ZONE });
    const out = await useCase.scan(watchOf([FREEZER]), new AbortController().signal, false);
    expect(out.wire?.zone).toBe(ZONE);
    expect(out.raw.map((a) => a.rule)).not.toContain('level');
  });

  it('finds what the history shows: a freezer that warmed up', async () => {
    const { client, useCase } = make();
    client.answer = () =>
      wire({ [FREEZER.entity]: series((_h, i, n) => (i >= n - 48 ? -4 : -18)) }, { zone: ZONE });
    const out = await useCase.scan(
      watchOf([FREEZER], { states: statesOf(state(FREEZER.entity, '-4', { unit_of_measurement: '°C' })) }),
      new AbortController().signal,
      false,
    );
    expect(out.raw.find((a) => a.entity === FREEZER.entity)?.rule).toBe('level');
  });

  it('asks nothing when no sensor has history: it keeps the wire the watch had and runs the live rules', async () => {
    const { client, useCase } = make();
    const kept = wire({}, {}, NOW);
    const out = await useCase.scan(watchOf([BATTERY], { wire: kept }), new AbortController().signal, false);
    expect(client.callsTo('read')).toHaveLength(0);
    expect(out.wire).toBe(kept);
    expect(out.raw.map((a) => a.id)).toEqual(['battery:sensor.door_battery']);
  });

  it('rejects with the reason the history could not be read', async () => {
    const { client, useCase } = make();
    client.failNext('read', new Error('Home Assistant HTTP 502'));
    await expect(
      useCase.scan(watchOf([FREEZER]), new AbortController().signal, false),
    ).rejects.toThrow('Home Assistant HTTP 502');
  });

  it('rejects when the signal aborts while the history is read', async () => {
    const { client, useCase } = make();
    const controller = new AbortController();
    const release = client.holdNext('read');
    const pending = useCase.scan(watchOf([FREEZER]), controller.signal, false);
    controller.abort(new Error('superseded'));
    release();
    await expect(pending).rejects.toThrow('superseded');
  });

  it('rejects at once for a signal that is already aborted, even with nothing to inspect', async () => {
    const { useCase } = make();
    const controller = new AbortController();
    controller.abort(new Error('gone'));
    await expect(useCase.scan(watchOf([]), controller.signal, false)).rejects.toThrow('gone');
  });

  it('gives the screen a turn between sensors once a slice runs past 10 ms', async () => {
    const { useCase } = make();
    let clock = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => (clock += 11));
    const turns = vi.spyOn(globalThis, 'setTimeout');
    await useCase.scan(
      watchOf([BATTERY, sub('sensor.other_battery', 'battery', 'Other', '%')]),
      new AbortController().signal,
      false,
    );
    expect(turns).toHaveBeenCalledTimes(2);
  });
});
