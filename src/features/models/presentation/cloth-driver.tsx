'use client';
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { MathUtils, Vector3, type Object3D } from 'three';
import { useKnobs } from '@/core/lib/quality.store';
import { keepAlive } from '@/core/lib/frame-pacer.utils';
import { useReducedMotion } from '@/core/hooks/use-reduced-motion';
import { live } from '@/features/sky/domain/sky-live.runtime';
import { clothConfig, worthSimulating } from '@/features/models/domain/cloth-budget.utils';
import type { ClothEnv } from '@/features/models/domain/cloth-env.utils';
import {
  breathe,
  nudge,
  setOpen,
  settle,
  stepCloth,
  wake,
} from '@/features/models/domain/cloth-sim.utils';
import { airAt, outdoorSource, type AirSource } from '@/features/models/domain/cloth-wind.utils';
import type { ClothGather, ClothRole } from '@/features/models/domain/cloth.model';
import {
  dropAwake,
  onNudge,
  turnToSimulate,
  type NudgeAt,
} from '@/features/models/domain/cloth.runtime';
import { buildRig, writeRig, type ClothRig } from './cloth-rig.utils';
import { shown, viewOf, type View } from './cloth-view.utils';

export type ClothDriverProps = {
  id: string;
  /** The placed copy of the model (src/features/scene3d/presentation/model-mesh.tsx) and the size of the template it was made from. */
  copy: Object3D;
  native: Vector3;
  /** The piece's own size in metres (the item), and its elevation. */
  w: number;
  h: number;
  d: number;
  elev: number;
  role: ClothRole;
  gather: ClothGather;
  /** The rod line in metres above the base; undefined = the top edge. */
  hang: number | undefined;
  /** How open the linked cover says the curtain is (0 drawn .. 1 gathered); undefined = no reading, it keeps the look it was modelled with. */
  goal: number | undefined;
  env: ClothEnv;
};

const OPEN_RATE = 2.5; // 1/s: how fast the cloth is drawn open or shut (the catalog curtains use the same)
const MAX_STEPS = 2; // fixed steps per frame: a slow frame drops simulated time instead of spiralling
const BLOWN = 0.05; // m/s of air that keeps a sleeping cloth awake
const TAP_SPEED = 1.6; // m/s of a Live mode tap

/**
 * Draws the open and close, and when the tier allows it the cloth physics, of a curtain made from an imported model (docs/curtains.md). Renders nothing: every frame it moves the
 * vertices of the copy's own position buffers (`cloth-rig.utils.ts`) with the solver of `cloth-sim.utils.ts`. Reads its inputs through a ref, so a new reading from Home Assistant
 * is no React work here; the solver sleeps once the cloth is still and the scene then needs no frames for it.
 */
export default function ClothDriver(props: ClothDriverProps) {
  const knobs = useKnobs().cloth;
  const reduced = useReducedMotion();
  const camera = useThree((s) => s.camera);
  const screenH = useThree((s) => s.size.height);
  const latest = useRef(props);
  latest.current = props;
  const rigRef = useRef<ClothRig | null>(null);
  const state = useRef({
    open: 0,
    acc: 0,
    view: { onScreen: false, dist: 0, px: 0 } as View,
    outKey: 0,
    envKey: '',
  });
  const outdoor = useRef<AirSource>({ dx: 0, dz: 0, ms: 0, gusty: 0 });
  const air = useRef({ x: 0, y: 0, z: 0, flutter: 0 });
  const all = useRef<AirSource[]>([]);
  const { copy, id, w, h, d, elev, role, gather, hang, native } = props;
  const { nx, ny, substeps, iterations, hz } = knobs;

  // build the rig when the copy, the piece's size, its settings or the tier's grid change
  useEffect(() => {
    const rig = buildRig({
      copy,
      native,
      dims: { w, h, d },
      gather,
      config: (side) =>
        clothConfig(
          { nx, ny, substeps, iterations, hz, awake: 0 },
          { w, h, d, elev },
          { side, hang, role, id },
        ),
    });
    rigRef.current = rig;
    if (rig) {
      state.current.open = latest.current.goal ?? 0;
      setOpen(rig.sim, state.current.open);
      settle(rig.sim);
      rig.sim.colliders = latest.current.env.colliders;
      writeRig(rig);
      keepAlive();
    }
    return () => {
      rigRef.current = null;
      rig?.dispose();
      dropAwake(id);
    };
    // the tier's `awake` count does not change the grid, so it is not a dependency
    // eslint-disable-next-line react-hooks/exhaustive-deps -- latest props are read through the ref
  }, [copy, native, w, h, d, elev, role, gather, hang, id, nx, ny, substeps, iterations, hz]);

  // a tap nudges the cloth, in addition to whatever the tap does (the Curtain card)
  useEffect(
    () =>
      onNudge(id, (p: NudgeAt) => {
        const rig = rigRef.current;
        if (!rig || reduced) return;
        const local = copy.worldToLocal(new Vector3(p.x, p.y, p.z)).multiply(rig.scale);
        const dir = camera
          .getWorldDirection(new Vector3())
          .transformDirection(copy.matrixWorld.clone().invert());
        nudge(rig.sim, local, { x: dir.x, y: 0, z: dir.z }, TAP_SPEED);
        keepAlive();
      }),
    [id, copy, camera, reduced],
  );

  useFrame(({ clock }, rawDt) => {
    const rig = rigRef.current;
    if (!rig) return;
    const p = latest.current;
    const st = state.current;
    const dt = Math.min(rawDt, 0.1);
    const { sim } = rig;
    let dirty = false;

    // open and close: the cloth follows the linked cover; no reading keeps it as imported
    const goal = p.goal ?? 0;
    if (st.open !== goal) {
      st.open = reduced ? goal : MathUtils.damp(st.open, goal, OPEN_RATE, dt);
      if (Math.abs(st.open - goal) < 0.002) st.open = goal;
      setOpen(sim, st.open);
      dirty = true;
      keepAlive();
    }

    // simulate only a curtain that is shown, near and big enough, and one of the tier's nearest few
    let wants = false;
    if (!reduced && knobs.awake > 0 && shown(copy)) {
      wants = worthSimulating(viewOf(camera, copy, p.h, screenH, st.view));
    }
    const simulate = turnToSimulate(id, wants, st.view.dist, clock.elapsedTime, knobs.awake);

    if (simulate) {
      const env = p.env;
      if (st.envKey !== env.key) {
        st.envKey = env.key;
        sim.colliders = env.colliders;
        all.current = [...env.sources, outdoor.current];
        wake(sim);
      }
      const out = Math.round(env.exposure > 0 ? live.wind * 2 : 0);
      if (out !== st.outKey) {
        st.outKey = out;
        wake(sim);
      }
      outdoorSource(
        outdoor.current,
        { ms: live.wind, gust: live.gust, dirX: live.windX, dirZ: live.windZ },
        env.exposure,
        env.rotDeg,
      );
      const a = airAt(all.current, clock.elapsedTime, sim.cfg.seed, air.current);
      if (Math.hypot(a.x, a.z) > BLOWN) wake(sim);
      breathe(sim);
      st.acc += dt;
      const step = 1 / sim.cfg.hz;
      for (let n = 0; st.acc >= step && n < MAX_STEPS; n++) {
        st.acc -= step;
        if (stepCloth(sim, a)) dirty = true;
      }
      if (st.acc > step * MAX_STEPS) st.acc = 0;
      if (!sim.asleep) keepAlive();
    } else if (!sim.asleep || dirty) {
      st.acc = 0;
      settle(sim); // not simulated (or no longer): the cloth hangs in its pose and the model still gathers
      dirty = true;
    }
    if (dirty) writeRig(rig);
  });
  return null;
}
