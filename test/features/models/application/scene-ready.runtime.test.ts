import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { modelJob, startSceneGate } from '@/features/models/application/scene-ready.runtime';
import { useSceneReady } from '@/features/models/application/scene-ready.store';
import { gateKeysOf, modelIdOfKind } from '@/features/models/domain/scene-ready.utils';
import { FakeModelTemplates } from '@test/features/models/domain/model-templates.fake';

const gate = () => useSceneReady.getState();
const flush = () => vi.advanceTimersByTimeAsync(0);

/** The plan of the brief: 10 placed pieces, 5 distinct models (one piece is plain). */
const CATALOG = Object.fromEntries(
  ['a', 'b', 'c', 'd', 'e'].map((n) => [`my_${n}`, { model: { id: `m_${n}` } }]),
);
const KINDS = ['my_a', 'my_a', 'my_a', 'my_b', 'my_b', 'my_c', 'my_d', 'my_e', 'my_e', 'plain'];

function setup(present = ['m_a', 'm_b', 'm_c', 'm_d', 'm_e']) {
  const templates = new FakeModelTemplates();
  for (const id of present) templates.ids.add(id);
  const warm = vi.fn<() => Promise<void>>(async () => undefined);
  const { models: ids } = gateKeysOf(
    KINDS.map((kind) => ({ kind })),
    (kind) => modelIdOfKind(kind, CATALOG, {}),
  );
  const jobs = ids.map((id) => modelJob(id, templates, warm));
  return { templates, warm, ids, jobs };
}

describe('the scene ready gate, end to end on the templates', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    gate().reset();
  });
  afterEach(() => {
    gate().reset();
    vi.useRealTimers();
  });

  it('waits for the 5 distinct models of a plan of 10 pieces, warms each, and opens when all are in', async () => {
    const { jobs, ids, warm, templates } = setup();
    expect(ids).toHaveLength(5);

    startSceneGate(jobs, 12_000);
    expect(gate().phase).toBe('waiting');
    await flush();

    expect(gate().phase).toBe('ready');
    expect(gate().end).toBe('all');
    expect(warm).toHaveBeenCalledTimes(5);
    expect(templates.callsTo('acquire')).toHaveLength(5); // each model asked once
  });

  it('fetches at most 4 models at a time, in parallel, and starts the fifth when one is done', async () => {
    const { jobs, templates } = setup();
    const releases = jobs.map(() => templates.holdNext('acquire'));

    startSceneGate(jobs, 12_000);
    await flush();
    expect(templates.callsTo('acquire')).toHaveLength(4);

    releases[0]();
    await flush();
    expect(templates.callsTo('acquire')).toHaveLength(5);
    expect(gate().phase).toBe('waiting');

    for (const release of releases.slice(1)) release();
    await flush();
    expect(gate().end).toBe('all');
  });

  it('waits for the warm-up too: a model parsed but not yet on the GPU is not settled', async () => {
    const { jobs, warm } = setup();
    let finish = () => {};
    warm.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );

    startSceneGate(jobs.slice(0, 1), 12_000);
    await flush();
    expect(gate().phase).toBe('waiting');

    finish();
    await flush();
    expect(gate().end).toBe('all');
  });

  it('frees a loading slot while an earlier model warms, and warms one model at a time', async () => {
    const { jobs, templates, warm } = setup();
    let warming = 0;
    let peak = 0;
    const finish: (() => void)[] = [];
    warm.mockImplementation(async () => {
      peak = Math.max(peak, ++warming);
      await new Promise<void>((resolve) => finish.push(resolve));
      warming--;
    });

    startSceneGate(jobs, 12_000);
    await flush();

    expect(templates.callsTo('acquire')).toHaveLength(5); // the fifth did not wait for the first warm-up
    expect(finish).toHaveLength(1);
    for (let i = 0; i < 5; i++) {
      finish.shift()?.();
      await flush();
    }
    expect(peak).toBe(1);
    expect(gate().end).toBe('all');
  });

  it('counts a model whose file is missing as settled: the gate opens, the stand-in stays', async () => {
    const { jobs, warm } = setup(['m_a', 'm_b', 'm_c', 'm_d']); // m_e is not on the server

    startSceneGate(jobs, 12_000);
    await flush();

    expect(gate().end).toBe('all');
    expect(gate().settled.m_e).toBe('failed');
    expect(warm).toHaveBeenCalledTimes(4);
  });

  it('counts a warm-up that throws as loaded (it only costs the hitch it hides) and an acquire that throws as failed', async () => {
    const { jobs, warm, templates } = setup();
    warm.mockRejectedValueOnce(new Error('context lost'));
    templates.failNext('acquire', new Error('boom'));

    startSceneGate(jobs, 12_000);
    await flush();

    expect(gate().end).toBe('all');
    expect(Object.values(gate().settled).sort()).toEqual([
      'failed',
      'loaded',
      'loaded',
      'loaded',
      'loaded',
    ]);
  });

  it('opens at the max wait when the server is slow, and the models still arrive afterwards', async () => {
    const { jobs, templates } = setup();
    const releases = jobs.map(() => templates.holdNext('acquire'));

    startSceneGate(jobs, 12_000);
    await vi.advanceTimersByTimeAsync(11_999);
    expect(gate().phase).toBe('waiting');
    await vi.advanceTimersByTimeAsync(1);
    expect(gate().phase).toBe('ready');
    expect(gate().end).toBe('timeout');

    for (const release of releases) release();
    await flush();
    expect(gate().end).toBe('timeout'); // the reason is not rewritten
  });

  it('gives its holds back when the splash has gone, and never starts a model that was still queued', async () => {
    const { jobs, templates } = setup();
    const releases = jobs.map(() => templates.holdNext('acquire'));

    const stop = startSceneGate(jobs, 5_000);
    await flush();
    stop(); // 4 running, 1 queued
    for (const release of releases) release();
    await flush();

    expect(templates.callsTo('acquire')).toHaveLength(4); // the queued one never started
    expect([...templates.held.values()].every((n) => n === 0)).toBe(true); // every hold was paired with a release
  });

  it('gives a hold back even when the splash left while the model was still loading', async () => {
    const { jobs, templates } = setup();
    const release = templates.holdNext('acquire');

    const stop = startSceneGate(jobs.slice(0, 1), 5_000);
    await flush();
    stop();
    expect(templates.held.get('m_a')).toBe(0);
    release();
    await flush();

    expect(templates.held.get('m_a')).toBe(0);
  });

  it('opens only after the finale (the whole scene compiled) which runs once every model is warmed', async () => {
    const { jobs, warm } = setup();
    const order: string[] = [];
    warm.mockImplementation(async () => void order.push('warm'));
    let finish = () => {};
    const finale = vi.fn(async () => {
      order.push('finale');
      await new Promise<void>((resolve) => (finish = resolve));
    });

    startSceneGate(jobs, 12_000, finale);
    await flush();

    expect(order).toEqual(['warm', 'warm', 'warm', 'warm', 'warm', 'finale']);
    expect(gate().phase).toBe('waiting'); // every model is in, the scene is still compiling

    finish();
    await flush();
    expect(gate().end).toBe('all');
    expect(finale).toHaveBeenCalledTimes(1);
  });

  it('still opens when the finale fails', async () => {
    const { jobs } = setup();

    startSceneGate(jobs, 12_000, () => Promise.reject(new Error('context lost')));
    await flush();

    expect(gate().end).toBe('all');
  });

  it('never starts the finale after the splash gave up', async () => {
    const { jobs, templates } = setup();
    const releases = jobs.map(() => templates.holdNext('acquire'));
    const finale = vi.fn(async () => undefined);

    const stop = startSceneGate(jobs, 12_000, finale);
    await flush();
    stop();
    for (const release of releases) release();
    await flush();

    expect(finale).not.toHaveBeenCalled();
  });
});
