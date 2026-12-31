// History replay: the state of the time bar and the swap of `useStore.states` while a past moment is shown.
// While replaying, the saved live map waits here, `states` holds the past, and src/features/replay/domain/replay-gate.utils.ts makes every write to Home Assistant refuse and every poll step aside.
// Nothing here is persisted and nothing here touches Home Assistant: the only request is the read-only GET /api/ha/history/replay.
import { create } from 'zustand';
import { getInjection } from '@/core/di/container';
import '@/features/replay/domain/replay.module';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { errorMessage } from '@/core/utils/guards.utils';
import { plainError } from '@/core/utils/plain-error.utils';
import { onHomeChange } from '@/core/services/home-assistant/ha-home.utils';
import type { IReplayHistoryRepository } from '@/features/replay/domain/replay-history.repository.interface';
import type { IReplayState } from '@/features/replay/domain/replay-state.service.interface';
import { REPLAY_TYPES } from '@/features/replay/domain/replay.types';
import { timedOut } from '@/core/utils/request-timeout.utils';
import { mergeStates } from '@/features/devices/domain/states-merge.utils';
import { useQuality } from '@/core/lib/quality.store';
import { useTimeCursor } from '@/features/time-machine/application/time-cursor.store';
import { overlayReplayEntities } from '@/features/time-machine/application/overlay-layer.registry';
import { useStore } from '@/features/plans/application/plans.store';
import {
  advance,
  clampTime,
  createReplayer,
  replayEntities,
  SUN,
  adjacentTime,
  eventTimes,
  spanFor,
  type ReplayHours,
  type Timeline,
} from '@/features/replay/domain/timeline.utils';

export const SPEEDS = [1, 10, 60, 360, 3600] as const;
export type Speed = (typeof SPEEDS)[number];

const TICK_MS = 250;
/** Eco and Light (and reduced motion) redraw the scene once a second while playing: still frames, not a film. */
const CALM_TICK_MS = 1000;
const tickMs = (): number =>
  useQuality.getState().tier === 'eco' ||
  useQuality.getState().tier === 'low' ||
  (typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    ? CALM_TICK_MS
    : TICK_MS;
/** A tab that was asleep must not jump hours ahead on waking: one tick never counts more than this much real time. */
const MAX_TICK_DT_MS = 1000;

type Status = 'idle' | 'loading' | 'ready' | 'error';

const EMPTY: Record<ReplayHours, string> = {
  24: 'Home Assistant has no history for the last 24 hours.',
  168: '7 days is not available: Home Assistant has no history that far back.',
  720: '30 days is not available: Home Assistant has no history that far back.',
};

type ReplayState = {
  /** The time bar is shown. */
  open: boolean;
  hours: ReplayHours;
  status: Status;
  /** Why the history is not there, as a plain sentence (never a runtime message). */
  error: string | null;
  /** The raw runtime message behind `error`, for a closed Details disclosure; null when `error` says it all. */
  errorDetail: string | null;
  timeline: Timeline | null;
  /** True while a past moment is on screen (controls off). False at the live end of the bar. */
  replaying: boolean;
  /** The moment shown (ms). The end of the timeline = now. */
  at: number;
  playing: boolean;
  speed: Speed;
  /** Open the time bar, on `hours` when given (an open bar changes to it). */
  show: (hours?: ReplayHours) => void;
  close: () => void;
  setHours: (h: ReplayHours) => void;
  retry: () => void;
  seek: (t: number) => void;
  /** Back to the live view; the bar stays open. */
  goLive: () => void;
  play: () => void;
  pause: () => void;
  setSpeed: (s: Speed) => void;
  /** Show the past at `t` (ms): opens the bar, widens the span when needed, waits for the history and seeks. False when `t` is older than 30 days or the history could not load. */
  jumpTo: (t: number) => Promise<boolean>;
  /** Seek to the next (1) or previous (-1) change of a light, door, cover, switch or motion sensor. */
  step: (dir: 1 | -1) => void;
  /** Move the moment on screen by `ms` (negative = back); from the live end it counts from now. "Same time yesterday" = shift(-86_400_000). */
  shift: (ms: number) => Promise<boolean>;
};

let saved: Record<string, HAState> | null = null; // the live map while a replay shows the past
let replayAt: ((t: number) => Record<string, HAState>) | null = null;
let timer: number | undefined;
let loading: AbortController | null = null;
let eventsOf: { tl: Timeline; times: number[] } | null = null; // the stops of "step by event", worked out once per loaded timeline

/** Resolved on first use, not when the module loads: the container binds the gate and the repository, and its modules must not run before this one is imported. */
const gate = () => getInjection<IReplayState>(REPLAY_TYPES.State);
const history = () => getInjection<IReplayHistoryRepository>(REPLAY_TYPES.HistoryRepository);

const stopTimer = () => {
  window.clearInterval(timer);
  timer = undefined;
};

/** Put the live map back (merged with the newest poll that arrived meanwhile), reopen the gate and ask for fresh states. Safe to call when not replaying. */
function leaveReplay() {
  stopTimer();
  if (!saved) return;
  gate().setReplaying(false);
  const poll = gate().takeLatestPoll();
  const live = poll ? mergeStates(saved, poll) : saved;
  saved = null;
  replayAt = null;
  useStore.setState({ states: live });
  void useStore.getState().refreshStates();
}

function showAt(t: number) {
  const states = useStore.getState().states;
  if (!replayAt) return;
  const next = replayAt(t);
  if (next !== states) useStore.setState({ states: next });
}

function enterReplay(tl: Timeline) {
  if (saved) return;
  saved = useStore.getState().states;
  replayAt = createReplayer(tl, saved);
  gate().setReplaying(true);
}

const NOTHING =
  'No devices of this plan are linked to Home Assistant yet, so there is nothing to replay.';

export const useReplay = create<ReplayState>()((set, get) => {
  async function load(hours: ReplayHours) {
    loading?.abort();
    const ctl = new AbortController();
    loading = ctl;
    get().goLive();
    const { plan, states } = useStore.getState();
    const ids = replayEntities(plan, states, overlayReplayEntities(plan, states));
    if (!Object.keys(states).length)
      return set({
        status: 'error',
        error: 'Home Assistant has not reported anything yet.',
        errorDetail: null,
        timeline: null,
      });
    if (!ids.some((id) => id !== SUN))
      return set({ status: 'error', error: NOTHING, errorDetail: null, timeline: null });
    set({ status: 'loading', error: null, errorDetail: null, timeline: null });
    try {
      const timeline = await history().load(ids, hours, ctl.signal);
      if (ctl.signal.aborted) return;
      if (!Object.keys(timeline.tracks).length)
        return set({
          status: 'error',
          error: EMPTY[hours],
          errorDetail: null,
          timeline: null,
        });
      set({ status: 'ready', timeline, at: timeline.to });
    } catch (e) {
      if (ctl.signal.aborted) return; // closed, or another load took over
      const raw = errorMessage(e);
      set({
        status: 'error',
        error: timedOut(e)
          ? 'The dashboard server did not answer.'
          : plainError(raw, 'Doshy could not read the history.'),
        errorDetail: raw,
        timeline: null,
      });
    }
  }

  function tick(last: { at: number }) {
    const now = Date.now();
    const dt = Math.min(MAX_TICK_DT_MS, now - last.at);
    last.at = now;
    const { timeline, at, speed } = get();
    if (!timeline) return get().pause();
    const next = advance(at, dt, speed, timeline.to);
    if (next.end) return get().goLive();
    set({ at: next.at });
    showAt(next.at);
  }

  return {
    open: false,
    hours: 24,
    status: 'idle',
    error: null,
    errorDetail: null,
    timeline: null,
    replaying: false,
    at: 0,
    playing: false,
    speed: 60,
    show: (hours) => {
      if (get().open) {
        if (hours) get().setHours(hours);
        return;
      }
      set(hours ? { open: true, hours } : { open: true });
      void load(get().hours);
    },
    close: () => {
      loading?.abort();
      loading = null;
      eventsOf = null; // the stops of the closed timeline are released with it
      leaveReplay();
      set({
        open: false,
        status: 'idle',
        error: null,
        errorDetail: null,
        timeline: null,
        replaying: false,
        playing: false,
      });
    },
    setHours: (hours) => {
      if (hours === get().hours) return;
      set({ hours });
      void load(hours);
    },
    retry: () => void load(get().hours),
    seek: (t) => {
      const { timeline } = get();
      if (!timeline) return;
      const at = clampTime(t, timeline.from, timeline.to);
      if (at >= timeline.to) return get().goLive(); // the live end of the bar is the live view
      enterReplay(timeline);
      set({ at, replaying: true });
      showAt(at);
    },
    jumpTo: async (t) => {
      const span = spanFor(t, Date.now());
      if (!span) return false; // older than the longest span the bar offers
      const s = get();
      const hours = span > s.hours ? span : s.hours; // widen, never narrow: what is on the bar stays reachable
      if (!s.open) set({ open: true });
      if (s.status !== 'ready' || hours !== s.hours) {
        set({ hours });
        await load(hours);
      }
      if (get().status !== 'ready') return false;
      get().seek(t);
      return true;
    },
    step: (dir) => {
      const { timeline, at, replaying } = get();
      if (!timeline) return;
      if (eventsOf?.tl !== timeline) eventsOf = { tl: timeline, times: eventTimes(timeline) };
      const next = adjacentTime(eventsOf.times, replaying ? at : timeline.to, dir);
      if (next !== undefined) get().seek(next);
    },
    shift: (ms) => {
      const { timeline, at, replaying } = get();
      return get().jumpTo((replaying ? at : (timeline?.to ?? Date.now())) + ms);
    },
    goLive: () => {
      leaveReplay();
      const { timeline } = get();
      set({ replaying: false, playing: false, at: timeline?.to ?? 0 });
    },
    play: () => {
      const { timeline, at, status } = get();
      if (status !== 'ready' || !timeline) return;
      stopTimer();
      get().seek(at >= timeline.to ? timeline.from : at); // from the live end it replays the whole span
      set({ playing: true });
      const last = { at: Date.now() };
      timer = window.setInterval(() => tick(last), tickMs()); // only while playing: a paused or live bar runs nothing
    },
    pause: () => {
      stopTimer();
      set({ playing: false });
    },
    setSpeed: (speed) => set({ speed }),
  };
});

/** The History tool, the palette command and the hotkey: open the time bar, or close it (which also leaves any replay). */
export function toggleReplay() {
  const s = useReplay.getState();
  if (s.open) s.close();
  else s.show();
}

// Another home on screen: a replay of the old home's history ends, and the live map it would put back is the old home's, so it is dropped too.
onHomeChange(() => {
  useReplay.getState().close();
  useStore.setState({ states: {} });
});

// The time cursor overlay layers read (src/features/time-machine/application/time-cursor.store.ts): this store is its only writer.
useReplay.subscribe((s) => {
  const at = s.replaying ? s.at : null;
  const range = s.timeline ? { from: s.timeline.from, to: s.timeline.to } : null;
  const cur = useTimeCursor.getState();
  if (
    cur.at === at &&
    cur.playing === s.playing &&
    cur.range?.from === range?.from &&
    cur.range?.to === range?.to
  )
    return;
  useTimeCursor.setState({ at, range, playing: s.playing });
});
