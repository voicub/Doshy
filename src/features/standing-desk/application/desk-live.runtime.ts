// What the 3D view knows about each desk right now, kept off React state (it changes every frame while a desk moves): the height drawn, the stored height, a held keypad
// button and a command sent to a real desk. The desk's own frame hook writes it, the pieces standing on the desk and the keypad read it.
import type { DeskCommand } from '@/features/standing-desk/domain/desk-motion.utils';

export type DeskLive = {
  /** Desktop height drawn this frame (m). */
  shown: number;
  /** Height stored in the plan (m): what the pieces on the desk were placed at. */
  committed: number;
  /** Scale of the piece (its height over its catalog height): a lift of 1 m of drawing is this many metres of world. */
  scale: number;
  /** A keypad button is held down: the desk runs to the end of its range in this direction until it is let go. */
  hold?: 1 | -1;
  /** The height asked of a real desk and until when that is believed over what the entity says. */
  command?: DeskCommand;
  /** A height the desk heads for on its own, to try a contact sensor's sit and stand heights in the inspector without any sensor: wins over the sensor until cleared. */
  preview?: number;
  /** The height the desk heads for this frame (written by the drive; the tip reads it to say Rising, Lowering, Standing or Sitting). */
  target?: number;
};

const live: Record<string, DeskLive | undefined> = {};

export const deskLiveOf = (id: string): DeskLive | undefined => live[id];

export function registerDesk(id: string, entry: DeskLive): void {
  live[id] = entry;
}

/** Forget a desk that left the scene, unless a newer registration replaced it already. */
export function forgetDesk(id: string, entry: DeskLive): void {
  if (live[id] === entry) delete live[id];
}

/** Starts (`h`) or ends (undefined) the preview of desk `id` (the owner's click already wakes the view). Does nothing for a desk that is not in the scene. */
export function setDeskPreview(id: string, h: number | undefined): void {
  const entry = live[id];
  if (!entry) return;
  entry.preview = h;
}

/** Seconds on the clock command times are measured on. */
export const deskNow = () => performance.now() / 1000;
