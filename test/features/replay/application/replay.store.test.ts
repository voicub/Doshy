import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import { makeItem, makePlan } from '@test/features/plans/domain/plan.fixture';
import { FakeReplayHistoryRepository } from '@test/features/replay/domain/replay-history.repository.fake';
import { FakeReplayState } from '@test/features/replay/domain/replay-state.service.fake';
import { HOUR, makeTimeline, T0 } from '@test/features/replay/domain/timeline.fixture';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Plan } from '@/features/plans/domain/plan.model';
import { REPLAY_TYPES } from '@/features/replay/domain/replay.types';
import type { IReplayHistoryRepository } from '@/features/replay/domain/replay-history.repository.interface';
import type { IReplayState } from '@/features/replay/domain/replay-state.service.interface';
import type { ReplayHours, Timeline } from '@/features/replay/domain/timeline.utils';
import { mergeStates } from '@/features/devices/domain/states-merge.utils';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const quality = vi.hoisted(() => ({ tier: 'high' }));
vi.mock('@/core/lib/quality.store', () => ({ useQuality: { getState: () => quality } }));

const refreshStates = vi.hoisted(() => vi.fn(async () => undefined));
const homeChange = vi.hoisted(() => ({ fire: null as ((id: string | null) => void) | null }));

type PlansMock = {
  plan: Plan;
  states: Record<string, HAState>;
  refreshStates: () => Promise<void>;
};
vi.mock('@/features/plans/application/plans.store', async () => {
  const { create } = await import('zustand');
  return { useStore: create<PlansMock>()(() => ({ plan: {} as Plan, states: {}, refreshStates })) };
});
vi.mock('@/core/services/home-assistant/ha-home.utils', () => ({
  onHomeChange: (fire: (id: string | null) => void) => {
    homeChange.fire = fire;
    return () => undefined;
  },
}));

const ha = (id: string, state: string, attributes: HAState['attributes'] = {}): HAState => ({
  entity_id: id,
  state,
  attributes,
});
const LIVE: Record<string, HAState> = {
  'light.lamp': ha('light.lamp', 'on', { friendly_name: 'Lamp', brightness: 90 }),
  'sun.sun': ha('sun.sun', 'above_horizon'),
  'weather.home': ha('weather.home', 'sunny'),
};
const LINKED = makePlan({ items: [makeItem({ entity: 'light.lamp' })] });
const TIMELINE = makeTimeline();

type Seed = { plan?: Plan; states?: Record<string, HAState> };

/** A fresh store on fakes; `answer` is what the history gives for the entities and span asked. */
async function load(
  answer: Timeline | ((entities: readonly string[], hours: ReplayHours) => Timeline) = TIMELINE,
  seed: Seed = {},
) {
  vi.resetModules();
  const repo = new FakeReplayHistoryRepository(answer);
  const gate = new FakeReplayState();
  bindFake<IReplayHistoryRepository>(REPLAY_TYPES.HistoryRepository, repo);
  bindFake<IReplayState>(REPLAY_TYPES.State, gate);
  const { useStore } = await import('@/features/plans/application/plans.store');
  useStore.setState({ plan: seed.plan ?? LINKED, states: seed.states ?? LIVE });
  const { useReplay, toggleReplay } = await import('@/features/replay/application/replay.store');
  return {
    repo,
    gate,
    useStore,
    toggleReplay,
    state: () => useReplay.getState(),
    states: () => useStore.getState().states,
  };
}

/** Lets a pending load settle (timers are fake). */
const settle = () => vi.advanceTimersByTimeAsync(0);
async function opened(...args: Parameters<typeof load>) {
  const ctx = await load(...args);
  ctx.state().show();
  await settle();
  return ctx;
}

beforeEach(() => {
  resetFakes();
  refreshStates.mockClear();
  homeChange.fire = null;
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  vi.stubGlobal('window', globalThis);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('show and load', () => {
  it('opens, loads the linked entities and the sun, and rests on the live end', async () => {
    const { repo, state } = await load();
    const release = repo.holdNext('load');
    state().show();
    expect(state()).toMatchObject({ open: true, status: 'loading', error: null, timeline: null });
    release();
    await settle();
    expect(state()).toMatchObject({ status: 'ready', timeline: TIMELINE, at: TIMELINE.to });
    expect(state().replaying).toBe(false);
    expect(repo.callsTo('load')[0].args.slice(0, 2)).toEqual([['sun.sun', 'light.lamp'], 24]);
  });

  it('does nothing when it is already open', async () => {
    const { repo, state } = await opened();
    state().show();
    await settle();
    expect(repo.callsTo('load')).toHaveLength(1);
  });

  it('says so when the plan links no device', async () => {
    const { repo, state } = await opened(TIMELINE, { plan: makePlan() });
    expect(state()).toMatchObject({
      status: 'error',
      error:
        'No devices of this plan are linked to Home Assistant yet, so there is nothing to replay.',
    });
    expect(repo.callsTo('load')).toEqual([]);
  });

  it('says so when Home Assistant has reported nothing yet', async () => {
    const { repo, state } = await opened(TIMELINE, { states: {} });
    expect(state()).toMatchObject({
      status: 'error',
      error: 'Home Assistant has not reported anything yet.',
    });
    expect(repo.callsTo('load')).toEqual([]);
  });

  it('explains an empty history for a day and for a week', async () => {
    const { state } = await opened(makeTimeline({ tracks: {} }));
    expect(state()).toMatchObject({
      status: 'error',
      error: 'Home Assistant has no history for the last 24 hours.',
      timeline: null,
    });
    state().setHours(168);
    await settle();
    expect(state().error).toBe(
      '7 days is not available: Home Assistant has no history that far back.',
    );
  });

  it('says it in plain words when the repository fails, and keeps the raw message for Details', async () => {
    const { repo, state } = await load();
    repo.failNext('load', new Error('Home Assistant HTTP 500'));
    state().show();
    await settle();
    expect(state()).toMatchObject({
      status: 'error',
      error: 'Home Assistant had a problem and could not answer.',
      errorDetail: 'Home Assistant HTTP 500',
      timeline: null,
    });
  });

  it('says the server did not answer when the request timed out', async () => {
    const { repo, state } = await load();
    repo.failNext('load', Object.assign(new Error('signal timed out'), { name: 'TimeoutError' }));
    state().show();
    await settle();
    expect(state().error).toBe('The dashboard server did not answer.');
  });

  it('retry loads again and recovers', async () => {
    const { repo, state } = await load();
    repo.failNext('load');
    state().show();
    await settle();
    expect(state().status).toBe('error');
    state().retry();
    await settle();
    expect(state()).toMatchObject({ status: 'ready', error: null });
    expect(repo.callsTo('load')).toHaveLength(2);
  });

  it('setHours reloads with the new span, and ignores the span already shown', async () => {
    const week = makeTimeline({ to: T0 + 168 * HOUR });
    const { repo, state } = await opened((_ids, hours) => (hours === 168 ? week : TIMELINE));
    state().setHours(24);
    await settle();
    expect(repo.callsTo('load')).toHaveLength(1);
    state().setHours(168);
    await settle();
    expect(state()).toMatchObject({ hours: 168, status: 'ready', timeline: week, at: week.to });
    expect(repo.callsTo('load')[1].args[1]).toBe(168);
  });

  it('close while loading aborts the request and ignores its late answer', async () => {
    const { repo, state } = await load();
    const release = repo.holdNext('load');
    state().show();
    state().close();
    expect((repo.callsTo('load')[0].args[2] as AbortSignal).aborted).toBe(true);
    release();
    await settle();
    expect(state()).toMatchObject({ open: false, status: 'idle', timeline: null, error: null });
  });

  it('a newer load wins over a slower older one', async () => {
    const week = makeTimeline({ to: T0 + 168 * HOUR });
    const { repo, state } = await load((_ids, hours) => (hours === 168 ? week : TIMELINE));
    const releaseDay = repo.holdNext('load');
    state().show();
    state().setHours(168);
    await settle();
    releaseDay();
    await settle();
    expect(state()).toMatchObject({ hours: 168, timeline: week });
  });
});

describe('seek and goLive', () => {
  it('seek inside the span shows the past and turns the controls off', async () => {
    const { gate, state, states } = await opened();
    state().seek(T0 + HOUR + 1000);
    expect(state()).toMatchObject({ replaying: true, at: T0 + HOUR + 1000 });
    expect(gate.callsTo('setReplaying').map((c) => c.args[0])).toEqual([true]);
    expect(gate.isReplaying()).toBe(true);
    expect(states()['light.lamp']).toMatchObject({
      state: 'on',
      attributes: { friendly_name: 'Lamp', brightness: 200 },
    });
    state().seek(T0 + HOUR / 2);
    expect(states()['light.lamp'].state).toBe('off');
    expect(states()['weather.home']).toBe(LIVE['weather.home']);
    expect(gate.callsTo('setReplaying')).toHaveLength(1);
  });

  it('seek is clamped to the span and does nothing before a timeline', async () => {
    const closed = await load();
    closed.state().seek(T0);
    expect(closed.state().replaying).toBe(false);
    const { state } = await opened();
    state().seek(T0 - 5 * HOUR);
    expect(state().at).toBe(T0);
  });

  it('seek to the end goes live and gives the saved states back', async () => {
    const { gate, state, states } = await opened();
    state().seek(T0 + HOUR);
    state().seek(T0 + 99 * HOUR);
    expect(state()).toMatchObject({ replaying: false, at: TIMELINE.to });
    expect(gate.isReplaying()).toBe(false);
    expect(states()).toBe(LIVE);
    expect(refreshStates).toHaveBeenCalledTimes(1);
  });

  it('goLive merges the newest parked poll into the saved states', async () => {
    const { gate, state, states } = await opened();
    state().seek(T0 + HOUR);
    const poll = [ha('light.lamp', 'off'), LIVE['sun.sun'], LIVE['weather.home']];
    gate.rememberPoll(poll);
    state().goLive();
    expect(states()).toEqual(mergeStates(LIVE, poll));
    expect(states()['light.lamp'].state).toBe('off');
    expect(states()['sun.sun']).toBe(LIVE['sun.sun']);
    expect(gate.callsTo('setReplaying').map((c) => c.args[0])).toEqual([true, false]);
    expect(gate.takeLatestPoll()).toBeNull();
    expect(refreshStates).toHaveBeenCalledTimes(1);
    expect(state()).toMatchObject({ replaying: false, playing: false, at: TIMELINE.to });
  });

  it('goLive while live touches nothing', async () => {
    const { gate, state, states } = await opened();
    state().goLive();
    expect(gate.callsTo('setReplaying')).toEqual([]);
    expect(refreshStates).not.toHaveBeenCalled();
    expect(states()).toBe(LIVE);
  });
});

describe('play', () => {
  it('does nothing before the history is ready', async () => {
    const { state } = await load();
    state().play();
    expect(state().playing).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('from the live end starts at the beginning and advances every 250 ms at the speed', async () => {
    const { state, states } = await opened();
    state().play();
    expect(state()).toMatchObject({ playing: true, replaying: true, at: T0 });
    expect(states()['light.lamp'].state).toBe('off');
    vi.advanceTimersByTime(250);
    expect(state().at).toBe(T0 + 15_000); // 250 ms at x60
    state().setSpeed(1);
    vi.advanceTimersByTime(250);
    expect(state().at).toBe(T0 + 15_250);
    state().setSpeed(60);
    vi.advanceTimersByTime(250 * 240); // an hour of replayed time later
    expect(state().at).toBe(T0 + 15_250 + 240 * 15_000);
    expect(states()['light.lamp'].state).toBe('on');
  });

  it('a tick never counts more than a second of real time', async () => {
    const { state } = await opened();
    state().play();
    vi.setSystemTime(Date.now() + HOUR); // a tab that slept for an hour
    vi.advanceTimersByTime(250);
    expect(state().at).toBe(T0 + 60_000);
  });

  it('resumes from where it was paused', async () => {
    const { state } = await opened();
    state().play();
    vi.advanceTimersByTime(250);
    state().pause();
    expect(state().playing).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(5000);
    expect(state().at).toBe(T0 + 15_000);
    expect(state().replaying).toBe(true);
    state().play();
    expect(state().at).toBe(T0 + 15_000);
  });

  it('reaching the end goes live and stops the timer', async () => {
    const { gate, state, states } = await opened();
    state().seek(TIMELINE.to - 20_000);
    state().play();
    vi.advanceTimersByTime(250);
    expect(state()).toMatchObject({ playing: true, replaying: true });
    vi.advanceTimersByTime(250);
    expect(state()).toMatchObject({ playing: false, replaying: false, at: TIMELINE.to });
    expect(gate.isReplaying()).toBe(false);
    expect(states()).toBe(LIVE);
    expect(vi.getTimerCount()).toBe(0);
    expect(refreshStates).toHaveBeenCalledTimes(1);
  });
});

describe('close and toggle', () => {
  it('close leaves the replay, stops playing and resets the bar', async () => {
    const { gate, state, states } = await opened();
    state().play();
    state().close();
    expect(state()).toMatchObject({
      open: false,
      status: 'idle',
      timeline: null,
      replaying: false,
      playing: false,
      error: null,
    });
    expect(gate.isReplaying()).toBe(false);
    expect(states()).toBe(LIVE);
    expect(vi.getTimerCount()).toBe(0);
    expect(refreshStates).toHaveBeenCalledTimes(1);
  });

  it('toggleReplay opens, then closes', async () => {
    const { toggleReplay, state } = await load();
    toggleReplay();
    await settle();
    expect(state()).toMatchObject({ open: true, status: 'ready' });
    toggleReplay();
    expect(state().open).toBe(false);
  });

  it('another home ends the replay and forgets the old home states', async () => {
    const { gate, state, states } = await opened();
    state().seek(T0 + HOUR);
    homeChange.fire?.('cabin');
    expect(state()).toMatchObject({ open: false, replaying: false });
    expect(gate.isReplaying()).toBe(false);
    expect(states()).toEqual({});
  });
});

/** A timeline that ends at the (fake) present: a lamp that goes on 20 h ago and off 5 h ago, a door that opens 10 h ago. */
const PAST = makeTimeline({
  from: T0 - 24 * HOUR,
  to: T0,
  tracks: {
    'light.lamp': {
      t: [T0 - 24 * HOUR, T0 - 20 * HOUR, T0 - 5 * HOUR],
      s: ['off', 'on', 'off'],
      a: [undefined, undefined, undefined],
    },
    'binary_sensor.door': {
      t: [T0 - 24 * HOUR, T0 - 10 * HOUR],
      s: ['off', 'on'],
      a: [undefined, undefined],
    },
    'sensor.temp': {
      t: [T0 - 24 * HOUR, T0 - 12 * HOUR],
      s: ['20', '21'],
      a: [undefined, undefined],
    },
    'sun.sun': { t: [T0 - 24 * HOUR], s: ['above_horizon'], a: [undefined] },
  },
});

describe('time machine: jump, step, shift and the time cursor', () => {
  it('jumpTo opens the bar, waits for the history and shows that moment', async () => {
    const { state } = await load(PAST);
    const done = state().jumpTo(T0 - 2 * HOUR);
    await settle();
    expect(await done).toBe(true);
    expect(state()).toMatchObject({
      open: true,
      status: 'ready',
      replaying: true,
      at: T0 - 2 * HOUR,
    });
  });

  it('jumpTo widens the span to reach back further and never narrows it', async () => {
    const { repo, state } = await load((_entities, hours) =>
      makeTimeline({ ...PAST, from: T0 - hours * HOUR }),
    );
    state().show();
    await settle();
    const done = state().jumpTo(T0 - 3 * 24 * HOUR);
    await settle();
    expect(await done).toBe(true);
    expect(state().hours).toBe(168);
    expect(repo.callsTo('load').map((c) => c.args[1])).toEqual([24, 168]);
    await state().jumpTo(T0 - HOUR);
    expect(state().hours).toBe(168);
  });

  it('jumpTo refuses a moment older than 30 days, and reports a history that cannot load', async () => {
    const { state } = await load(PAST);
    expect(await state().jumpTo(T0 - 31 * 24 * HOUR)).toBe(false);
    expect(state().open).toBe(false);
    const { state: broken, repo } = await load(PAST);
    repo.failNext('load');
    const done = broken().jumpTo(T0 - HOUR);
    await settle();
    expect(await done).toBe(false);
    expect(broken().status).toBe('error');
  });

  it('step goes to the next and the previous change of a device, skipping numbers', async () => {
    const { state } = await opened(PAST);
    state().step(-1); // from the live end: the last event is the lamp going off
    expect(state().at).toBe(T0 - 5 * HOUR);
    state().step(-1);
    expect(state().at).toBe(T0 - 10 * HOUR); // the door, not the 12 h temperature change
    state().step(1);
    expect(state().at).toBe(T0 - 5 * HOUR);
    state().seek(T0 - 21 * HOUR);
    state().step(-1);
    expect(state().at).toBe(T0 - 21 * HOUR); // nothing earlier than the first change after the window start...
  });

  it('shift moves the moment by a day, counting from now at the live end', async () => {
    const { state } = await load((_e, hours) => makeTimeline({ ...PAST, from: T0 - hours * HOUR }));
    state().show();
    await settle();
    const done = state().shift(-24 * HOUR + 1000);
    await settle();
    expect(await done).toBe(true);
    expect(state().at).toBe(T0 - 24 * HOUR + 1000);
  });

  it('writes the time cursor: null while live, the instant while replaying, the span of the bar', async () => {
    const { state } = await opened(PAST);
    const { useTimeCursor } = await import('@/features/time-machine/application/time-cursor.store');
    expect(useTimeCursor.getState()).toMatchObject({
      at: null,
      range: { from: PAST.from, to: PAST.to },
    });
    state().seek(T0 - 3 * HOUR);
    expect(useTimeCursor.getState().at).toBe(T0 - 3 * HOUR);
    state().goLive();
    expect(useTimeCursor.getState().at).toBeNull();
    state().close();
    expect(useTimeCursor.getState().range).toBeNull();
  });

  it('plays in whole seconds on Eco and Light', async () => {
    quality.tier = 'eco';
    const { state } = await opened(PAST);
    state().play();
    vi.advanceTimersByTime(250);
    expect(state().at).toBe(PAST.from);
    vi.advanceTimersByTime(750);
    expect(state().at).toBe(PAST.from + 60_000);
    quality.tier = 'high';
  });
});

describe('show on a span (the Time tab of the Layers sheet)', () => {
  it('opens straight on the span asked for, with one load for it', async () => {
    const { repo, state } = await load();
    state().show(168);
    await settle();
    expect(state()).toMatchObject({ open: true, hours: 168, status: 'ready' });
    expect(repo.callsTo('load')).toHaveLength(1);
    expect(repo.callsTo('load')[0].args[1]).toBe(168);
  });

  it('changes the span of a bar that is already open', async () => {
    const { repo, state } = await opened();
    state().show(720);
    await settle();
    expect(state().hours).toBe(720);
    expect(repo.callsTo('load').map((c) => c.args[1])).toEqual([24, 720]);
  });

  it('keeps the span it had when none is given', async () => {
    const { state } = await load();
    state().setHours(168);
    state().close();
    state().show();
    await settle();
    expect(state().hours).toBe(168);
  });
});
