// The time cursor: the instant the twin is showing. `at === null` means live (now); a number is a past instant (ms) the replay put on screen.
// Overlay layers read it to draw the state AT the cursor. Only the replay store (src/features/replay/application/replay.store.ts) writes it.
// Nothing is persisted: a reload is always live.
import { create } from 'zustand';

export type TimeCursor = {
  /** The past instant on screen (ms), or null while live. */
  at: number | null;
  /** The window the time bar can reach [from, to] (ms); null while the bar is closed. The cursor is always inside it. */
  range: { from: number; to: number } | null;
  /** Playback is running (layers may show that the picture is moving; Eco and Light still draw one frame per change). */
  playing: boolean;
};

export const useTimeCursor = create<TimeCursor>()(() => ({
  at: null,
  range: null,
  playing: false,
}));

/** The instant to draw: the cursor, or `now` while live. */
export const instantOf = (c: Pick<TimeCursor, 'at'>, now: number): number => c.at ?? now;
