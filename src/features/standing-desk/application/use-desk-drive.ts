import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useRef } from 'react';
import type { Def } from '@/features/catalog/domain/catalog.utils';
import { keepAlive } from '@/core/lib/frame-pacer.utils';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Item } from '@/features/plans/domain/plan.model';
import { entityHeight } from '@/features/standing-desk/domain/desk-entity.utils';
import {
  deskHeight,
  deskRange,
  type DeskRange,
} from '@/features/standing-desk/domain/desk-height.utils';
import {
  DESK_SPEED,
  REAL_DESK_SPEED,
  deskTarget,
  stepDesk,
  type DeskMotion,
} from '@/features/standing-desk/domain/desk-motion.utils';
import { deskNow, forgetDesk, registerDesk, type DeskLive } from './desk-live.runtime';

type Drive = {
  item: Item;
  def: Def;
  st: HAState | undefined;
  /** The piece's frame refs: `lift` is how far the desktop is above the pose its parts are drawn in. */
  lift: { current: number };
  /** Ease between heights; false (Eco, Light, reduced motion) jumps to the height at once. */
  animate: boolean;
};

/** The height a desk heads for this frame and how fast it may go there. */
function aim(range: DeskRange, stored: number, entity: number | null, live: DeskLive) {
  if (live.hold) return { h: live.hold > 0 ? range.hi : range.lo, speed: DESK_SPEED };
  const t = deskTarget({ stored, entity, command: live.command, now: deskNow(), range });
  return { h: t.h, speed: t.real ? REAL_DESK_SPEED : DESK_SPEED };
}

/**
 * Drives one height adjustable desk every frame: eases the drawn height toward what it should be (the plan's height, a real desk's reading, a held keypad
 * button), writes it into `lift` (the telescoping parts read it) and into the runtime the pieces standing on the desk follow. No React state changes while it moves.
 */
export function useDeskDrive({ item, def, st, lift, animate }: Drive): void {
  const range = deskRange(def);
  const stored = range ? deskHeight(item.params, range) : 0;
  const entity = range ? entityHeight(st, range) : null;
  const scale = item.h / def.h;
  const live = useRef<DeskLive | null>(null);
  const motion = useRef<DeskMotion | null>(null);
  const moved = useRef(false);
  if (!live.current && range) {
    const start = aim(range, stored, entity, { shown: stored, committed: stored, scale });
    live.current = { shown: start.h, committed: stored, scale };
    motion.current = { h: start.h, v: 0 };
  }
  useLayoutEffect(() => {
    const entry = live.current;
    if (!entry) return;
    entry.committed = stored;
    entry.scale = scale;
    registerDesk(item.id, entry);
    return () => forgetDesk(item.id, entry);
  }, [item.id, stored, scale]);

  useFrame((_, dt) => {
    const entry = live.current;
    const m = motion.current;
    if (!range || !entry || !m) return;
    const to = aim(range, stored, entity, entry);
    const next = animate ? stepDesk(m, to.h, dt, to.speed) : { h: to.h, v: 0 };
    motion.current = next;
    entry.shown = next.h;
    lift.current = Math.max(0, next.h - range.lo);
    const moving = next.h !== to.h || next.v !== 0;
    if (moving || moved.current) keepAlive(); // the top and what stands on it cast moving shadows; one more frame after it stops, so the pieces on the desk settle too
    moved.current = moving;
  });
}
