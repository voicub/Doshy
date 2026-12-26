'use client';
import { useThree } from '@react-three/fiber';
import { useEffect, useRef, type MutableRefObject, type RefObject } from 'react';
import { MathUtils, Vector3 } from 'three';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { useReducedMotion } from '@/core/hooks/use-reduced-motion';
import { useFreeArea } from '@/core/hooks/use-free-area';
import { mergeInsets, type Insets } from '@/core/lib/view-inset.utils';
import { findLevel } from '@/features/plans/domain/levels.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { turnBetween } from '@/features/plans/domain/room-view.utils';
import { isOrtho } from '@/features/scene3d/domain/camera.utils';
import {
  faceAzimuth,
  PINNED_RACK_MAX_ZOOM,
  rackFraming,
} from '@/features/racks/domain/rack-rig-camera.utils';
import { useRackUi } from './rack-ui.store';

const { DEG2RAD } = MathUtils;
const MIN_ZOOM = 10; // the scene's own limits (rig.tsx)
const MAX_ZOOM = 220;
/** The Rack panel lays out after the scene has asked for the framing (it is a lazy chunk that slides in): look again every LATE_MS for LATE_TICKS ticks and frame again when what it covers changed. */
const LATE_MS = 300;
const LATE_TICKS = 16;
const PANEL = '.rkp, .rk-embed-panel'; // the Rack panel (src/features/racks/presentation/rack-panel.tsx) or the embedded view's elevation (rack-embed-panel.tsx)
const PANEL_COLUMN = 0.6; // a panel narrower than this share of the screen is a column at one side
const SAME_PX = 8;

/** The part of the camera controls this hook reads. */
type Controls = {
  target: Vector3;
  getAzimuthalAngle: () => number;
  getPolarAngle: () => number;
  addEventListener: (type: 'start', fn: () => void) => void;
  removeEventListener: (type: 'start', fn: () => void) => void;
};

/** What `a` covers beyond `b`, side by side (a side `b` covers more than `a` goes negative: the shift is linear in it). */
const diffInsets = (a: Insets, b: Insets): Insets => ({
  left: a.left - b.left,
  right: a.right - b.right,
  top: a.top - b.top,
  bottom: a.bottom - b.bottom,
});
/** The camera rig's goal (rig.tsx): a timed move that also turns the camera about its target. */
type Goal = { target: Vector3; zoom: number; snap: boolean; turn?: number };
type View = { target: Vector3; zoom: number; azimuth: number };

/** What the Rack panel (`.rkp`) covers of a `width` x `height` canvas: a column at one side, or a sheet over the bottom. */
function panelCover(width: number, height: number): Insets | undefined {
  const r = document.querySelector(PANEL)?.getBoundingClientRect();
  if (!r || r.width < 1 || r.height < 1) return undefined;
  if (r.width > width * PANEL_COLUMN) return { left: 0, right: 0, top: 0, bottom: height - r.top };
  return r.left > width / 2
    ? { left: 0, right: width - r.left, top: 0, bottom: 0 }
    : { left: r.right, right: 0, top: 0, bottom: 0 };
}

const differs = (a: Insets, b: Insets): boolean =>
  (['left', 'right', 'top', 'bottom'] as const).some((k) => Math.abs(a[k] - b[k]) > SAME_PX);

/**
 * Opening a rack eases the camera to a front (or, in the rear view, a rear) view of it, the rack filling about 70 percent of the free height beside the panel; closing it eases
 * back to the view from before. Uses the scene's own camera goal (rig.tsx `Rig`): the timed move that turns about the target. Call it once, from the rig. The free area is what
 * the bars and the panels that report themselves cover (`useFreeArea`) plus the Rack panel's own box.
 */
export function useRackCamera(
  ctl: RefObject<Controls | null>,
  goal: MutableRefObject<Goal | null>,
): number {
  const get = useThree((s) => s.get);
  const size = useThree((s) => s.size);
  const { insets } = useFreeArea(size.width, size.height);
  const covered = useRef(insets);
  useEffect(() => {
    covered.current = insets; // read when the camera is asked, not at render
  }, [insets]);
  const frame = useRackUi((s) => s.frame);
  const open = useRackUi((s) => s.open);
  const reduced = useReducedMotion();
  const before = useRef<View | null>(null);
  // an embedded rack view fits the rack again whenever its frame changes size (the card's own width follows the dashboard, a phone turns); the app's panel layout never does
  const pinned = useRackUi((s) => s.pinned);
  const pinnedSize = pinned ? `${size.width}x${size.height}` : '';

  useEffect(() => {
    const ui = useRackUi.getState();
    if (!frame || ui.open !== frame.id) return undefined;
    let touched = false;
    let listening: Controls | null = null;
    const mark = () => void (touched = true);
    const cover = (w: number, h: number): Insets =>
      mergeInsets([covered.current, panelCover(w, h) ?? covered.current]);
    const solve = (): Insets | undefined => {
      const c = ctl.current; // the controls of a scene that has only just mounted may not exist yet: asked again on the next tick
      if (c && listening !== c) {
        listening?.removeEventListener('start', mark);
        c.addEventListener('start', mark);
        listening = c;
      }
      const { size: px, camera } = get();
      const plan = useStore.getState().plan;
      const item = plan.items.find((i) => i.id === frame.id);
      const def = item && CATALOG[item.kind];
      if (!c || !item || !def?.rack || !px.width || !isOrtho(camera)) return undefined;
      // from where the camera stands, not from the controls' last update(): controls made a moment ago (an embedded rack view opens one as the scene mounts) have not worked out their angles yet
      const off = camera.position.clone().sub(c.target);
      const azimuth = Math.atan2(off.x, off.z) / DEG2RAD;
      const elevation = Math.asin(off.y / (off.length() || 1)) / DEG2RAD;
      before.current ??= { target: c.target.clone(), zoom: camera.zoom, azimuth };
      const to = faceAzimuth(item.rot, useRackUi.getState().face);
      const inset = cover(px.width, px.height);
      const f = rackFraming(
        {
          x: item.x,
          y: item.y,
          rot: item.rot,
          elev: (item.elev ?? 0) + findLevel(plan, item.level).elevation,
          w: def.w,
          d: def.d,
          h: def.h,
        },
        {
          azimuth: to,
          elevation,
          width: px.width,
          height: px.height,
          inset,
          // the compact layouts already move the picture by a view offset for what the scene reports (live-inset.tsx): only the rest shifts the target
          shiftBy: camera.view?.enabled ? diffInsets(inset, covered.current) : inset,
          minZoom: MIN_ZOOM,
          maxZoom: ui.pinned ? PINNED_RACK_MAX_ZOOM : MAX_ZOOM,
        },
      );
      goal.current = {
        target: new Vector3(...f.target),
        zoom: f.zoom,
        snap: reduced,
        turn: turnBetween(azimuth, to) * DEG2RAD,
      };
      get().invalidate(); // the goal was set between frames
      return inset;
    };
    let last: Insets | undefined;
    const raf = requestAnimationFrame(() => void (last = solve()));
    // the panel is a lazy chunk that slides in, and a scene that has just mounted may not have its controls yet: look again for a few seconds, and frame again whenever what the panel covers changed (not once the owner has moved the view)
    let ticks = 0;
    const watch = window.setInterval(() => {
      const { size: px } = get();
      if (touched || ++ticks > LATE_TICKS) return window.clearInterval(watch);
      if (!last) last = solve();
      else if (px.width && differs(last, cover(px.width, px.height))) last = solve();
    }, LATE_MS);
    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(watch);
      listening?.removeEventListener('start', mark);
    };
    // the camera is asked once per `frame` request (open, switch face) and, in an embedded rack view, once per frame size; everything else is read at that moment
  }, [frame, pinnedSize, ctl, goal, get, reduced]);

  // closing: ease back to the view from before the rack was opened
  useEffect(() => {
    const view = before.current;
    const c = ctl.current;
    if (open || !view || !c) return;
    before.current = null;
    goal.current = {
      target: view.target,
      zoom: view.zoom,
      snap: reduced,
      turn: turnBetween(c.getAzimuthalAngle() / DEG2RAD, view.azimuth) * DEG2RAD,
    };
    get().invalidate();
  }, [open, ctl, goal, get, reduced]);
  return pinned ? PINNED_RACK_MAX_ZOOM : MAX_ZOOM; // the zoom ceiling the controls should hold
}
