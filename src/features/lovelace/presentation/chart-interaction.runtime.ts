import { isDoubleTap, TAP_SLOP } from '@/features/lovelace/domain/lovelace-actions.utils';
import { snapTime } from '@/features/lovelace/domain/lovelace-chart-hit.utils';
import type { ChartScene } from '@/features/lovelace/domain/lovelace-chart-scene.model';
import {
  dragRange,
  isFull,
  keyStep,
  minSpanOf,
  panRange,
  pinchRange,
  zoomAround,
  type Range,
} from '@/features/lovelace/domain/lovelace-chart-zoom.utils';
import type {
  ChartOverlay,
  OverlayStyle,
} from '@/features/lovelace/presentation/chart-overlay.runtime';

// Pointer, touch, wheel and keyboard on the plot: hover and touch scrub show the crosshair and tooltip, a mouse drag zooms to a range (or pans when already zoomed), Ctrl or Cmd with the
// wheel and a two finger pinch zoom, a double tap or double click resets. Everything draws into the overlay; only a zoom change asks the card to repaint.

export type InteractionHost = {
  scene(): ChartScene | undefined;
  /** the whole period */ bounds(): Range | undefined;
  zoom(): Range | null;
  setZoom(r: Range | null): void;
  enabled(): boolean;
  overlay: ChartOverlay;
  style(): OverlayStyle;
};

const TOUCH_LINGER_MS = 2400;
const WHEEL_ZOOM = 0.0022;
const KEY_ZOOM = 0.7;

type Drag = { mode: 'select' | 'pan'; x0: number; range0: Range; moved: boolean };

export function attachInteraction(plot: HTMLElement, host: InteractionHost): () => void {
  const pointers = new Map<number, { x: number; type: string }>();
  let drag: Drag | null = null;
  let pinch: { t1: number; t2: number } | null = null;
  let lastTap: number | null = null;
  let linger = 0;
  let keyTime: number | null = null;

  const local = (e: { clientX: number }): number => e.clientX - plot.getBoundingClientRect().left;
  const view = (): Range | null => {
    const s = host.scene();
    return s ? s.window : null;
  };

  const showAt = (x: number, y?: number): void => {
    const scene = host.scene();
    if (!scene || x < scene.plot.x - 1 || x > scene.plot.x + scene.plot.w + 1)
      return void host.overlay.hide();
    const t = snapTime(
      scene.series.map((s) => s.hit),
      scene.x.invert(x),
    );
    if (t === null) return void host.overlay.hide();
    keyTime = t;
    host.overlay.show(scene, t, host.style(), y);
  };

  const apply = (r: Range | null): void => {
    const b = host.bounds();
    host.setZoom(r && b && !isFull(r, b) ? r : null);
  };

  const down = (e: PointerEvent): void => {
    pointers.set(e.pointerId, { x: local(e), type: e.pointerType });
    try {
      plot.setPointerCapture(e.pointerId);
    } catch {
      // a synthetic or already finished pointer cannot be captured; hover and drag still work without it
    }
    window.clearTimeout(linger);
    const scene = host.scene();
    const bounds = host.bounds();
    if (!scene || !bounds) return;
    if (pointers.size === 2 && host.enabled()) {
      const [a, b] = [...pointers.values()];
      pinch = { t1: scene.x.invert(a.x), t2: scene.x.invert(b.x) };
      drag = null;
      host.overlay.hide();
      return;
    }
    if (e.pointerType === 'mouse' && e.button === 0 && host.enabled()) {
      const zoomed = host.zoom() !== null;
      drag = {
        mode: zoomed && !e.shiftKey ? 'pan' : 'select',
        x0: local(e),
        range0: scene.window,
        moved: false,
      };
    }
    if (e.pointerType !== 'mouse') showAt(local(e), e.clientY - plot.getBoundingClientRect().top);
  };

  const move = (e: PointerEvent): void => {
    const x = local(e);
    const known = pointers.get(e.pointerId);
    if (known) known.x = x;
    const scene = host.scene();
    const bounds = host.bounds();
    if (!scene || !bounds) return;
    if (pinch && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const r = pinchRange(pinch.t1, pinch.t2, a.x, b.x, scene.plot, bounds, minSpanOf(bounds));
      if (r) apply(r);
      return;
    }
    if (drag) {
      if (!drag.moved && Math.abs(x - drag.x0) > TAP_SLOP) drag.moved = true;
      if (drag.moved && drag.mode === 'select') return host.overlay.select(scene, drag.x0, x);
      if (drag.moved && drag.mode === 'pan') {
        const span = drag.range0.to - drag.range0.from;
        return apply(panRange(drag.range0, bounds, (-(x - drag.x0) * span) / scene.plot.w));
      }
      return;
    }
    if (e.pointerType === 'mouse' || known) showAt(x, e.clientY - plot.getBoundingClientRect().top);
  };

  const up = (e: PointerEvent): void => {
    const known = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    const scene = host.scene();
    const bounds = host.bounds();
    if (drag && scene && bounds) {
      const d = drag;
      drag = null;
      if (d.moved && d.mode === 'select') {
        const r = dragRange(
          scene.x.invert(d.x0),
          scene.x.invert(local(e)),
          bounds,
          minSpanOf(bounds),
        );
        host.overlay.hide();
        if (r) apply(r);
        return;
      }
    }
    if (known && known.type !== 'mouse') {
      const now = Date.now();
      if (isDoubleTap(lastTap, now) && host.enabled()) {
        lastTap = null;
        apply(null);
        host.overlay.hide();
        return;
      }
      lastTap = now;
      linger = window.setTimeout(() => host.overlay.hide(), TOUCH_LINGER_MS);
    }
  };

  const leave = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse' && !drag) host.overlay.hide();
  };

  const wheel = (e: WheelEvent): void => {
    const scene = host.scene();
    const bounds = host.bounds();
    if (!scene || !bounds || !host.enabled()) return;
    const cur = view();
    if (!cur) return;
    const minSpan = minSpanOf(bounds);
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      apply(
        zoomAround(cur, bounds, scene.x.invert(local(e)), Math.exp(e.deltaY * WHEEL_ZOOM), minSpan),
      );
    } else if (host.zoom() && (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY))) {
      e.preventDefault();
      const px = e.shiftKey && e.deltaX === 0 ? e.deltaY : e.deltaX;
      apply(panRange(cur, bounds, (px * (cur.to - cur.from)) / scene.plot.w));
    }
  };

  const key = (e: KeyboardEvent): void => {
    const scene = host.scene();
    const bounds = host.bounds();
    if (!scene || !bounds) return;
    const times = [...new Set(scene.series.flatMap((s) => s.hit.pts.map((p) => p.t)))].sort(
      (a, b) => a - b,
    );
    const idx = keyTime === null ? -1 : times.findIndex((t) => t >= keyTime! - 1);
    const go = (i: number): void => {
      const t = times[Math.max(0, Math.min(times.length - 1, i))];
      if (t !== undefined) {
        keyTime = t;
        host.overlay.show(scene, t, host.style());
      }
    };
    const cur = scene.window;
    const minSpan = minSpanOf(bounds);
    const handled = ((): boolean => {
      switch (e.key) {
        case 'ArrowRight':
          if (e.shiftKey && host.enabled()) apply(panRange(cur, bounds, keyStep(cur)));
          else go(idx < 0 ? 0 : idx + 1);
          return true;
        case 'ArrowLeft':
          if (e.shiftKey && host.enabled()) apply(panRange(cur, bounds, -keyStep(cur)));
          else go(idx < 0 ? times.length - 1 : idx - 1);
          return true;
        case 'Home':
          go(0);
          return true;
        case 'End':
          go(times.length - 1);
          return true;
        case '+':
        case '=':
          if (host.enabled())
            apply(zoomAround(cur, bounds, keyTime ?? (cur.from + cur.to) / 2, KEY_ZOOM, minSpan));
          return true;
        case '-':
          if (host.enabled())
            apply(
              zoomAround(cur, bounds, keyTime ?? (cur.from + cur.to) / 2, 1 / KEY_ZOOM, minSpan),
            );
          return true;
        case '0':
        case 'Escape':
          apply(null);
          host.overlay.hide();
          return true;
        default:
          return false;
      }
    })();
    if (handled) e.preventDefault();
  };

  const dbl = (): void => {
    if (host.enabled()) apply(null);
  };
  const blur = (): void => void host.overlay.hide();

  plot.addEventListener('pointerdown', down);
  plot.addEventListener('pointermove', move);
  plot.addEventListener('pointerup', up);
  plot.addEventListener('pointercancel', up);
  plot.addEventListener('pointerleave', leave);
  plot.addEventListener('wheel', wheel, { passive: false });
  plot.addEventListener('keydown', key);
  plot.addEventListener('dblclick', dbl);
  plot.addEventListener('blur', blur);
  return () => {
    window.clearTimeout(linger);
    for (const [type, fn] of [
      ['pointerdown', down],
      ['pointermove', move],
      ['pointerup', up],
      ['pointercancel', up],
      ['pointerleave', leave],
      ['keydown', key],
      ['dblclick', dbl],
      ['blur', blur],
    ] as const)
      plot.removeEventListener(type, fn as EventListener);
    plot.removeEventListener('wheel', wheel);
  };
}
