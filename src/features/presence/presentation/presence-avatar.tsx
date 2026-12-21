'use client';
import { useFrame, useThree } from '@react-three/fiber';
import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Color, MathUtils, MeshBasicMaterial, MeshStandardMaterial, type Group } from 'three';
import { keepAlive } from '@/core/lib/frame-pacer.utils';
import { advance, startWalk, type Walk } from '@/features/presence/domain/presence-walk.utils';
import { isolationOf, within } from '@/features/plans/domain/room-isolate.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Pt } from '@/features/plans/domain/plan.model';
import type { Grid } from '@/features/ambient/domain/vacuum-grid.utils';
import { pointAt } from '@/features/ambient/domain/vacuum-search.utils';
import ActivityGlyph from '@/features/health/presentation/activity-glyph';
import type { ActivityWord } from '@/features/health/domain/health-metrics.constants';
import { Marker } from '@/features/scene3d/presentation/declutter-marker';
import { FIG_H, discGeometry, figureGeometry, spotMaterial } from './presence-figure.utils';
import './presence-avatar.css';

/** Top of the floor slab above the storey's elevation (RoomFloor's FLOOR_T): people stand on it. */
const FLOOR_TOP = 0.06;
const STEP_M = 0.55; // metres per step (bob rhythm)
const BOB = 0.035;
const SWAY = 0.03; // rad
const POP_S = 0.3; // seconds a new avatar takes to grow in
const DT_MAX = 0.1;
const GLIDE_RATE = 5; // 1/s: how fast a radar-driven figure catches up with its target

export type Placed = {
  entity: string;
  name: string;
  roomName: string;
  color: string;
  letter: string;
  roomId: string;
  level: string;
  /** Height of the storey's floor (m). */
  elevation: number;
  /** Where the avatar stands in its room (plan metres). */
  x: number;
  y: number;
  /** Nobody can say who: a neutral silhouette with a question mark (src/features/occupancy). */
  anonymous?: boolean;
  /** How sure we are (as an opacity): 1 solid, lower when only a guess or a fading sensor holds the figure there. */
  alpha?: number;
  /** The position comes from a radar and moves in small steps: glide to it instead of walking the floor grid. */
  glide?: boolean;
  /** What the person's phone says they are doing, when Health is on (src/features/health): a small glyph in the tag. */
  activity?: ActivityWord;
};

type Props = {
  p: Placed;
  /** Balanced and up: a 3D figure. Otherwise a flat disc, static. */
  figure: boolean;
  /** A figure may walk between rooms (and grow in): not with reduced motion. */
  animate: boolean;
  /** The storey is shown. */
  shown: boolean;
  gridFor: (level: string) => Grid | null;
};

/**
 * One person in the scene. The group is moved from useFrame, never through React; `keepAlive` is called only while a walk or the grow-in runs, so a still
 * house idles at about zero cost. The little bob and sway of a standing figure ride on frames somebody else already asked for.
 */
function PresenceAvatar({ p, figure, animate, shown, gridFor }: Props) {
  const root = useRef<Group>(null);
  const body = useRef<Group>(null);
  const invalidate = useThree((s) => s.invalidate);
  const at = useRef<Pt>({ x: p.x, y: p.y });
  const walk = useRef<Walk | null>(null);
  const heading = useRef(0);
  const grow = useRef(1);
  const goal = useRef<Pt | null>(null);
  const seen = useRef<{ room: string; level: string } | null>(null);
  const showing = useRef(shown);
  showing.current = shown;
  const phase = useMemo(() => (p.x * 7.3 + p.y * 3.1) % (Math.PI * 2), [p.x, p.y]);

  const alpha = p.alpha ?? 1;
  const material = useMemo(() => {
    const fade = { transparent: alpha < 1, opacity: alpha, depthWrite: alpha >= 1 };
    return figure
      ? new MeshStandardMaterial({
          color: new Color(p.color),
          roughness: 0.65,
          metalness: 0,
          emissive: new Color(p.color),
          emissiveIntensity: 0.18,
          ...fade,
        })
      : new MeshBasicMaterial({ color: new Color(p.color), ...fade });
  }, [figure, p.color, alpha]);
  useEffect(() => () => material.dispose(), [material]);

  const base = p.elevation + FLOOR_TOP;
  useLayoutEffect(() => {
    const was = seen.current;
    seen.current = { room: p.roomId, level: p.level };
    const grid = gridFor(p.level);
    const sameRoom = was !== null && was.level === p.level && was.room === p.roomId;
    if (p.glide && sameRoom && animate && figure) {
      goal.current = { x: p.x, y: p.y }; // a radar follows the body: slide to the new reading
      walk.current = null;
      invalidate();
      return;
    }
    goal.current = null;
    // a walk to the new spot (also when another person's arrival nudged this spot: no jumping); too short, walled off or another storey: it appears there
    walk.current =
      was !== null && was.level === p.level && animate && figure && grid
        ? startWalk(grid, at.current, { x: p.x, y: p.y })
        : null;
    if (!walk.current) {
      at.current = { x: p.x, y: p.y };
      if (was !== null && (was.room !== p.roomId || was.level !== p.level) && animate && figure)
        grow.current = 0;
    }
    root.current?.position.set(at.current.x, base, at.current.y);
    invalidate();
  }, [p.roomId, p.level, p.x, p.y, p.glide, base, animate, figure, gridFor, invalidate]);

  useFrame(({ clock }, rawDt) => {
    const g = root.current;
    const b = body.current;
    if (!g || !b) return;
    const dt = Math.min(rawDt, DT_MAX);
    const zone = isolationOf(useStore.getState()); // Room mode: only the people inside the isolated room
    g.visible =
      showing.current &&
      (!zone || (zone.level === p.level && within(zone.rects, at.current.x, at.current.y, 0.1)));

    let lift = 0;
    const w = walk.current;
    if (w) {
      keepAlive(false); // the only reason to keep drawing: somebody is on the move (a person casts no sun shadow, so the shadow pass is skipped)
      const next = advance(w, dt);
      const pos = pointAt(next.route, next.s);
      at.current = { x: pos.x, y: pos.y };
      heading.current = Math.atan2(pos.hx, pos.hy);
      g.position.set(pos.x, base, pos.y);
      lift = Math.abs(Math.sin((next.s / STEP_M) * Math.PI)) * BOB;
      walk.current = next.s >= next.route.len ? null : next;
    }
    const to = goal.current;
    if (!w && to) {
      keepAlive(false);
      const dx = to.x - at.current.x;
      const dy = to.y - at.current.y;
      if (Math.hypot(dx, dy) < 0.01) {
        at.current = to;
        goal.current = null;
      } else {
        const k = 1 - Math.exp(-GLIDE_RATE * dt);
        at.current = { x: at.current.x + dx * k, y: at.current.y + dy * k };
        heading.current = Math.atan2(dx, dy);
      }
      g.position.set(at.current.x, base, at.current.y);
    }
    if (grow.current < 1) {
      keepAlive(false);
      grow.current = Math.min(1, grow.current + dt / POP_S);
    }
    if (figure) {
      b.rotation.y = heading.current;
      b.scale.setScalar(MathUtils.smootherstep(grow.current, 0, 1) || 0.001);
      b.position.y = animate ? (w ? lift : Math.sin(clock.elapsedTime * 1.6 + phase) * 0.01) : 0;
      b.rotation.z = animate && !w ? Math.sin(clock.elapsedTime * 1.1 + phase) * SWAY : 0;
    }
  });

  return (
    <group ref={root}>
      <group ref={body}>
        {figure ? (
          <mesh geometry={figureGeometry()} material={material} />
        ) : (
          <mesh geometry={discGeometry()} material={material} position-y={0.012} />
        )}
      </group>
      {figure && <mesh geometry={discGeometry()} material={spotMaterial} position-y={0.004} />}
      <Marker
        id={`presence:${p.entity}`}
        kind="badge"
        position={[0, figure ? FIG_H + 0.1 : 0.3, 0]}
      >
        <div
          className="ppl-tag"
          style={{ ['--pc' as string]: p.color }}
          title={`${p.name}: ${p.roomName}`}
          aria-label={`${p.name}, in ${p.roomName}`}
          data-anon={p.anonymous ? '' : undefined}
          data-act={p.activity}
        >
          {p.letter}
          {p.activity && p.activity !== 'unknown' && <ActivityGlyph word={p.activity} size={11} />}
        </div>
      </Marker>
    </group>
  );
}

export default memo(PresenceAvatar);
