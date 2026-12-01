'use client';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import type { WebGLRenderer } from 'three';
import { Declutter, type Anchor } from '@/features/scene3d/domain/declutter.utils';
import { isolationOf } from '@/features/plans/domain/room-isolate.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Slab } from '@/features/scene3d/domain/occlusion.utils';
import { useDeclutter } from '@/features/scene3d/application/declutter-state.store';
import { useReducedMotion } from '@/core/hooks/use-reduced-motion';
import { useLevelVisibility } from '@/features/scene3d/application/use-level';
import { useAutoCuts } from '@/features/scene3d/application/facing-state.store';
import {
  DOT_PX,
  SMOOTH,
  TOUCH_PX,
  ZOOM_IN,
  ZOOM_OUT,
} from '@/features/scene3d/domain/declutter-marker.constants';
import { wallSlabs } from '@/features/scene3d/domain/wall-slabs.utils';
import { deviceWalls } from '@/features/scene3d/domain/wall-facing.utils';
import { clusterEls, entries, layerOf, ui, type Entry } from './declutter-markers.registry';
import { showLayout } from './declutter-dom.utils';
import { gatherAnchors, trackSight } from './declutter-gather.utils';
import { record } from './declutter-cost.utils';
import './declutter-layer.css';

/** Finds (or makes) the label layer in the canvas wrapper, tracks the coarse pointer, closes opened dots on a tap elsewhere or Escape, and tears the cluster buttons down. */
function useLayerLifecycle(
  gl: WebGLRenderer,
  layerRef: MutableRefObject<HTMLElement | null>,
  touch: MutableRefObject<boolean>,
) {
  useEffect(() => {
    const parent = gl.domElement.parentElement;
    if (parent) layerRef.current = layerOf(parent);
    const mq = window.matchMedia('(pointer: coarse)');
    const sync = () => void (touch.current = mq.matches);
    sync();
    mq.addEventListener('change', sync);
    // a tap anywhere but on an opened dot, cluster or fan closes them
    const away = (ev: Event) => {
      if (!ui.open && !ui.expanded) return;
      if (ev.target instanceof Element && ev.target.closest('.dc-open, .dc-cluster, .dc-fan'))
        return;
      ui.open = ui.expanded = null;
    };
    const esc = (ev: KeyboardEvent) =>
      ev.key === 'Escape' && (ui.open || ui.expanded) && (ui.open = ui.expanded = null);
    window.addEventListener('pointerdown', away, true);
    window.addEventListener('keydown', esc);
    return () => {
      mq.removeEventListener('change', sync);
      window.removeEventListener('pointerdown', away, true);
      window.removeEventListener('keydown', esc);
      for (const c of clusterEls.values()) (c.btn.remove(), c.g.remove());
      clusterEls.clear();
      layerRef.current = null;
    };
  }, [gl]);
}

/** Mount once inside the Canvas, after the camera rig. */
export default function DeclutterLayer() {
  const engine = useMemo(() => new Declutter(), []);
  const gl = useThree((s) => s.gl);
  const reduced = useReducedMotion();
  const zoomedIn = useRef(false);
  const touch = useRef(false);
  const layerRef = useRef<HTMLElement | null>(null);
  const on = useDeclutter((s) => s.on);
  const plan = useStore((s) => s.plan);

  useLayerLifecycle(gl, layerRef, touch);

  // a new plan or the switch flipping starts the layout afresh
  useEffect(() => {
    engine.reset();
    ui.open = ui.expanded = null;
  }, [engine, on, plan.rooms]);

  const fs = useRef<{ key: string; plan: unknown; settling: boolean }>({
    key: '',
    plan: null,
    settling: true,
  });
  const ov = useRef({ v: 0, tx: 0, ty: 0, tz: 0, slabs: null as Slab[] | null }).current; // the sight line toward the camera, and which walls it was tested against
  const cutaway = useStore((s) => s.cutaway);
  const { activeId, visible } = useLevelVisibility();
  const auto = useAutoCuts(activeId, true); // labels hidden behind a wall follow each wall's own state: only the walls that are cut let a label behind them show
  const held = useStore((s) => (s.view === 'live' ? deviceWalls(s.plan) : undefined)); // a wall that carries a device never lowers, so it keeps hiding what is behind it
  const slabs = useRef<Slab[]>([]);
  slabs.current = useMemo(
    () => wallSlabs(plan, cutaway, auto, activeId, visible, held),
    [plan, cutaway, auto, activeId, visible, held],
  );
  const list = useRef<Entry[]>([]);
  const anchors = useRef<Anchor[]>([]);

  useFrame((state, dt) => {
    const layer = layerRef.current;
    if (!layer) return;
    const t0 = performance.now();
    const cam = state.camera;
    cam.updateMatrixWorld(); // the controls moved it earlier this frame; markers follow the same camera the canvas draws
    const W = state.size.width;
    const H = state.size.height;
    const { plan: pl, focusRoom } = useStore.getState();
    const zoom = 'zoom' in cam && typeof cam.zoom === 'number' ? cam.zoom : 1; // the rig is orthographic: zoom = pixels per metre
    if (zoom >= ZOOM_IN) zoomedIn.current = true;
    else if (zoom < ZOOM_OUT) zoomedIn.current = false;
    const isTouch = touch.current;
    const declutter = useDeclutter.getState().on;
    const f = fs.current;
    const gkey = `${W}|${H}|${declutter}|${isTouch}|${ui.expanded}|${ui.open}|${focusRoom}|${zoomedIn.current}`;
    trackSight(ov, cam, slabs.current);
    // nothing below changes unless a label moved, resized or changed class, the view changed, or a slide is still settling: an idle scene costs the projection only
    let dirty = gkey !== f.key || pl !== f.plan || f.settling;
    f.key = gkey;
    f.plan = pl;
    const minPx = isTouch ? TOUCH_PX : 0;
    const dotPx = isTouch ? TOUCH_PX : DOT_PX;

    const items = list.current;
    const anch = anchors.current;
    items.length = anch.length = 0;
    const zone = isolationOf(useStore.getState()); // the same for every marker this frame
    dirty =
      gatherAnchors({
        cam,
        W,
        H,
        plan: pl,
        focusRoom,
        declutter,
        zoomedIn: zoomedIn.current,
        minPx,
        dotPx,
        zone,
        ov,
        slabs: slabs.current,
        items,
        anch,
      }) || dirty;

    let engineMs = 0;
    if (dirty) {
      const te = performance.now();
      const res = engine.update(anch, {
        on: declutter,
        expanded: ui.expanded,
        minTarget: isTouch ? TOUCH_PX : 32,
        bounds: { w: W, h: H },
      });
      engineMs = performance.now() - te;
      f.settling = showLayout(layer, items, anch, res, reduced ? 1 : 1 - Math.exp(-dt * SMOOTH));
    }

    if (process.env.NODE_ENV !== 'production')
      record(performance.now() - t0, entries.size, zoom, dirty, engineMs);
  });

  return null;
}
