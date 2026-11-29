'use client';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import {
  clampView,
  fitView,
  isZoomed,
  lerpView,
  panBy,
  pinch,
  VIEW_H,
  VIEW_W,
  zoomAt,
  ZOOM_MAX,
  type Box,
  type View,
} from '@/features/mobile/domain/mobile-floorplan.utils';
import type { Pt } from '@/features/plans/domain/plan.model';

const DRAG_SLOP = 6; // viewport units a finger must move before it is a drag and not a tap
const DOUBLE_TAP_MS = 320;
const GLIDE_MS = 200;
const KEY_STEP = 40;
const BUTTON_ZOOM = 1.6;
const DOUBLE_TAP_ZOOM = 2.5;

type Touch = { start: Pt; last: Pt };

/**
 * Pan and zoom of the floor plan. The view lives in a ref and is written straight to the DOM (the plan group's transform and the `--k` variable that
 * keeps labels and dots at one size), coalesced on animation frames, so a gesture costs no React renders; React gets the final view when the gesture
 * ends (that is what `zoomed` and the controls read).
 *
 * Gestures: two fingers pinch and move, wheel with Ctrl or Cmd (or any wheel once zoomed in) zooms at the cursor, one finger or the mouse drags only when
 * the plan is zoomed in, so a swipe on a plan that fits still scrolls the page (the caller sets `touch-action: pan-y` then, `none` when zoomed).
 * A double tap zooms in at the tap, or back to fit when zoomed. Keys on the focused viewport: + - 0 and the arrows.
 */
export function useFloorplanView(box: Box, glide: boolean) {
  const fit = useRef(fitView(box)).current;
  const [view, setView] = useState<View>(fit);
  const svg = useRef<SVGSVGElement>(null);
  const group = useRef<SVGGElement>(null);
  const now = useRef<View>(fit);
  const touches = useRef(new Map<number, Touch>());
  const rect = useRef({ left: 0, top: 0, sx: 1, sy: 1 });
  const raf = useRef(0);
  const glideRaf = useRef(0);
  const wheelRaf = useRef(0);
  const dragging = useRef(false);
  const lastTap = useRef({ at: 0, x: 0, y: 0 });
  const zoomed = isZoomed(view, fit.k);

  const apply = useCallback(
    (next: View) => {
      const v = clampView(next, box, fit.k);
      now.current = v;
      group.current?.setAttribute('transform', `translate(${v.x} ${v.y}) scale(${v.k})`);
      svg.current?.style.setProperty('--k', String(v.k));
    },
    [box, fit.k],
  );
  const commit = useCallback(() => setView(now.current), []);
  const stop = useCallback(() => {
    cancelAnimationFrame(glideRaf.current);
    glideRaf.current = 0;
  }, []);

  /** Move to `to`: eased over a moment, or at once when nothing may animate. */
  const goTo = useCallback(
    (to: View) => {
      stop();
      const target = clampView(to, box, fit.k);
      if (!glide) {
        apply(target);
        return commit();
      }
      const from = now.current;
      const t0 = performance.now();
      const step = (t: number) => {
        const p = Math.min(1, (t - t0) / GLIDE_MS);
        apply(lerpView(from, target, 1 - (1 - p) ** 3));
        if (p < 1) glideRaf.current = requestAnimationFrame(step);
        else commit();
      };
      glideRaf.current = requestAnimationFrame(step);
    },
    [apply, box, commit, fit.k, glide, stop],
  );

  const zoomBy = useCallback(
    (factor: number, px = VIEW_W / 2, py = VIEW_H / 2) =>
      goTo(zoomAt(now.current, factor, px, py, fit.k, fit.k * ZOOM_MAX)),
    [fit.k, goTo],
  );
  const reset = useCallback(() => goTo(fit), [fit, goTo]);

  const at = (e: { clientX: number; clientY: number }): Pt => ({
    x: (e.clientX - rect.current.left) * rect.current.sx,
    y: (e.clientY - rect.current.top) * rect.current.sy,
  });

  /** Fold every pointer move since the last frame into the view. */
  const flush = useCallback(() => {
    raf.current = 0;
    const list = [...touches.current.values()];
    if (list.length === 2) {
      const [a, b] = list;
      apply(pinch(now.current, [a.start, b.start], [a.last, b.last], fit.k, fit.k * ZOOM_MAX));
      for (const t of list) t.start = t.last;
    } else if (list.length === 1 && dragging.current) {
      const [t] = list;
      apply(panBy(now.current, t.last.x - t.start.x, t.last.y - t.start.y));
      t.start = t.last;
    }
  }, [apply, fit.k]);

  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    stop();
    const r = e.currentTarget.getBoundingClientRect();
    rect.current = {
      left: r.left,
      top: r.top,
      sx: VIEW_W / (r.width || 1),
      sy: VIEW_H / (r.height || 1),
    };
    const p = at(e);
    touches.current.set(e.pointerId, { start: p, last: p });
    if (touches.current.size === 2) {
      for (const [id, t] of touches.current) {
        e.currentTarget.setPointerCapture(id);
        t.start = t.last;
      }
      dragging.current = false;
    }
  };

  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    const t = touches.current.get(e.pointerId);
    if (!t) return;
    if (e.pointerType === 'mouse' && !e.buttons) return void touches.current.delete(e.pointerId); // the button was let go off the plan
    t.last = at(e);
    if (touches.current.size === 1 && !dragging.current) {
      const far = Math.hypot(t.last.x - t.start.x, t.last.y - t.start.y) > DRAG_SLOP;
      if (!far || !isZoomed(now.current, fit.k)) return;
      dragging.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      t.start = t.last;
    }
    if (!raf.current) raf.current = requestAnimationFrame(flush);
  };

  const onPointerEnd = (e: PointerEvent<SVGSVGElement>) => {
    const t = touches.current.get(e.pointerId);
    if (!t) return;
    const tap =
      e.type === 'pointerup' &&
      touches.current.size === 1 &&
      !dragging.current &&
      Math.hypot(t.last.x - t.start.x, t.last.y - t.start.y) <= DRAG_SLOP;
    touches.current.delete(e.pointerId);
    if (raf.current) {
      cancelAnimationFrame(raf.current);
      flush();
    }
    if (touches.current.size === 1) {
      const [rest] = [...touches.current.values()];
      rest.start = rest.last; // the finger left behind carries on as a drag
      dragging.current = isZoomed(now.current, fit.k);
    } else if (!touches.current.size) dragging.current = false;
    if (tap) {
      const p = t.last;
      const prev = lastTap.current;
      const double =
        e.timeStamp - prev.at < DOUBLE_TAP_MS && Math.hypot(p.x - prev.x, p.y - prev.y) < 30;
      lastTap.current = double ? { at: 0, x: 0, y: 0 } : { at: e.timeStamp, x: p.x, y: p.y };
      if (double && isZoomed(now.current, fit.k)) reset();
      else if (double) zoomBy(DOUBLE_TAP_ZOOM, p.x, p.y);
    } else if (!touches.current.size) commit();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.target !== e.currentTarget) return;
    const arrow: Record<string, [number, number]> = {
      ArrowLeft: [KEY_STEP, 0],
      ArrowRight: [-KEY_STEP, 0],
      ArrowUp: [0, KEY_STEP],
      ArrowDown: [0, -KEY_STEP],
    };
    if (e.key === '+' || e.key === '=') zoomBy(BUTTON_ZOOM);
    else if (e.key === '-') zoomBy(1 / BUTTON_ZOOM);
    else if (e.key === '0') reset();
    else if (arrow[e.key] && isZoomed(now.current, fit.k))
      goTo(panBy(now.current, ...arrow[e.key]));
    else return;
    e.preventDefault();
  };

  // A wheel is only the plan's once the person asked for it (Ctrl or Cmd, which is also how a trackpad pinch arrives) or it is already zoomed in:
  // a plain wheel over a plan that fits must still scroll the page. React's onWheel is passive, so this one is attached by hand.
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey || isZoomed(now.current, fit.k))) return;
      e.preventDefault();
      stop();
      const r = el.getBoundingClientRect();
      const p = {
        x: ((e.clientX - r.left) * VIEW_W) / (r.width || 1),
        y: ((e.clientY - r.top) * VIEW_H) / (r.height || 1),
      };
      apply(
        zoomAt(
          now.current,
          Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.002)),
          p.x,
          p.y,
          fit.k,
          fit.k * ZOOM_MAX,
        ),
      );
      cancelAnimationFrame(wheelRaf.current);
      wheelRaf.current = requestAnimationFrame(commit);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [apply, commit, fit.k, stop]);

  useEffect(
    () => () => {
      cancelAnimationFrame(raf.current);
      cancelAnimationFrame(glideRaf.current);
      cancelAnimationFrame(wheelRaf.current);
    },
    [],
  );

  return {
    svg,
    group,
    fit,
    view,
    zoomed,
    zoomIn: () => zoomBy(BUTTON_ZOOM),
    zoomOut: () => zoomBy(1 / BUTTON_ZOOM),
    reset,
    bind: {
      onPointerDown,
      onPointerMove,
      onPointerUp: onPointerEnd,
      onPointerCancel: onPointerEnd,
    },
    onKeyDown,
  };
}
