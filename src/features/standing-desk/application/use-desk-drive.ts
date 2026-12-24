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
  DESK_ACCEL,
  DESK_SPEED,
  REAL_DESK_SPEED,
  deskTarget,
  stepDesk,
  type DeskMotion,
} from '@/features/standing-desk/domain/desk-motion.utils';
import {
  deskSensorCfg,
  isDeskSensor,
  sensorAccel,
  sensorTarget,
  type SensorCfg,
} from '@/features/standing-desk/domain/desk-sensor.utils';
import { deskNow, forgetDesk, registerDesk, type DeskLive } from './desk-live.runtime';

type Drive = {
  item: Item;
  def: Def;
  st: HAState | undefined;
  /** The piece's frame refs: `lift` is how far the desktop is above the pose its parts are drawn in. */
  lift: { current: number };
  /** Ease between heights; false (Eco, Light, reduced motion) jumps to the height at once. */
  animate: boolean;
  /** A move that follows a contact sensor, or the inspector's test, eases unless the viewer asked for reduced motion: it is rare, event driven and costs a few frames at the tier's ambient rate, so Eco shows it too. */
  smooth: boolean;
};

type Aim = { h: number; speed: number; accel: number };

/** The sensor settings of a desk, whether a contact sensor is linked, and the height it asks for (null: no usable reading). */
type SensorAim = { cfg: SensorCfg; linked: boolean; ask: number | null };

/** The height a desk heads for this frame, how fast it may go there and how softly it starts and stops. */
function aim(
  range: DeskRange,
  stored: number,
  entity: number | null,
  live: DeskLive,
  sensor: SensorAim,
  at: number,
): Aim {
  if (live.hold)
    return { h: live.hold > 0 ? range.hi : range.lo, speed: DESK_SPEED, accel: DESK_ACCEL };
  const { cfg, linked, ask } = sensor;
  if (live.preview !== undefined || linked) {
    const h = live.preview ?? ask ?? at; // a linked sensor with no reading: hold the last height
    return { h, speed: cfg.speed, accel: sensorAccel(cfg.speed) };
  }
  const t = deskTarget({ stored, entity, command: live.command, now: deskNow(), range });
  return { h: t.h, speed: t.real ? REAL_DESK_SPEED : DESK_SPEED, accel: DESK_ACCEL };
}

/**
 * Drives one height adjustable desk every frame: eases the drawn height toward what it should be (the plan's height, a real desk's reading, a held keypad
 * button), writes it into `lift` (the telescoping parts read it) and into the runtime the pieces standing on the desk follow. No React state changes while it moves.
 */
export function useDeskDrive({ item, def, st, lift, animate, smooth }: Drive): void {
  const range = deskRange(def);
  const stored = range ? deskHeight(item.params, range) : 0;
  const sensorLinked = isDeskSensor(item.entity);
  const entity = range && !sensorLinked ? entityHeight(st, range) : null;
  const cfg = range ? deskSensorCfg(item.params, range) : null;
  const ask = cfg && sensorLinked ? sensorTarget(st, cfg) : null;
  const sensor = cfg ? { cfg, linked: sensorLinked, ask } : null;
  const scale = item.h / def.h;
  const live = useRef<DeskLive | null>(null);
  const motion = useRef<DeskMotion | null>(null);
  const moved = useRef(false);
  const seen = useRef(ask !== null); // a sensor reading has been seen: the first one after the page opens is where the desk already is, not a move to watch; later ones (also after an outage) are moves
  if (!live.current && range && sensor) {
    const start = aim(
      range,
      stored,
      entity,
      { shown: stored, committed: stored, scale },
      sensor,
      stored,
    );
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
    if (!range || !entry || !m || !sensor) return;
    const to = aim(range, stored, entity, entry, sensor, m.h);
    const first = sensorLinked && ask !== null && !seen.current && entry.preview === undefined;
    seen.current ||= ask !== null;
    const eases = sensorLinked || entry.preview !== undefined ? smooth : animate;
    const next = eases && !first ? stepDesk(m, to.h, dt, to.speed, to.accel) : { h: to.h, v: 0 };
    motion.current = next;
    entry.shown = next.h;
    entry.target = to.h;
    lift.current = Math.max(0, next.h - range.lo);
    const moving = next.h !== to.h || next.v !== 0;
    if (moving || moved.current) keepAlive(); // the top and what stands on it cast moving shadows; one more frame after it stops, so the pieces on the desk settle too
    moved.current = moving;
  });
}
