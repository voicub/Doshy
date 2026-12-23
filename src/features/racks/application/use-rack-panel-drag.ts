'use client';
import { useCallback, useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';
import type { ElevationDevice, Grid } from '@/features/racks/domain/rack-elevation.utils';
import { fitSentence, moveGear } from '@/features/racks/domain/rack-ops.utils';
import { uRange } from '@/features/racks/domain/rack-names.utils';
import { DRAG_SLOP_PX, dragTarget, type DragTarget } from './rack-drag.utils';
import { useRackUi } from './rack-ui.store';
import { rackEdit } from './use-rack-edit';

export type DragState = {
  id: string;
  /** True once the pointer has moved past the slop: before that it is still a tap. */
  moving: boolean;
  startY: number;
  y: number;
  target: DragTarget | null;
};

type Args = {
  svg: RefObject<SVGSVGElement | null>;
  grid: Grid;
  rack: Item;
  items: readonly Item[];
  editable: boolean;
  /** Said politely to a screen reader: where the piece would land, why it cannot, what was done. */
  say: (text: string) => void;
};

/** View box coordinates of a pointer event (the SVG is scaled to its container, so client pixels are not the drawing's). */
function toView(
  svg: SVGSVGElement,
  e: { clientX: number; clientY: number },
): { x: number; y: number } | null {
  const m = svg.getScreenCTM();
  if (!m) return null;
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
  return { x: p.x, y: p.y };
}

/**
 * Pointer driven drag of one device to another U, with the pointer captured on the SVG. A mouse or pen drags from anywhere on the device; a finger drags from the grip of the
 * selected device only (a drag on the body would be a scroll). Drop = ONE undo step through `moveGear`; a place that does not fit is refused with the reason said aloud.
 * Esc during a drag cancels it. Returns the live drag (for the preview) and the handlers to put on the SVG and on a device.
 */
export function useRackDrag({ svg, grid, rack, items, editable, say }: Args) {
  const [drag, setDrag] = useState<DragState | null>(null);
  const live = useRef<DragState | null>(null);
  const dev = useRef<ElevationDevice | null>(null);
  const set = useCallback((d: DragState | null) => {
    live.current = d;
    setDrag(d);
  }, []);

  const begin = useCallback(
    (e: PointerEvent<SVGElement>, device: ElevationDevice, fromGrip: boolean) => {
      const el = svg.current;
      if (!el || !editable || e.button > 0) return;
      if (e.pointerType === 'touch' && !fromGrip) return; // a finger on the body scrolls the list
      const p = toView(el, e);
      if (!p) return;
      el.setPointerCapture(e.pointerId);
      dev.current = device;
      set({ id: device.item.id, moving: false, startY: p.y, y: p.y, target: null });
    },
    [svg, editable, set],
  );

  const move = useCallback(
    (e: PointerEvent<SVGSVGElement>) => {
      const cur = live.current;
      const device = dev.current;
      const el = svg.current;
      if (!cur || !device || !el) return;
      const p = toView(el, e);
      if (!p) return;
      const moving = cur.moving || Math.abs(p.y - cur.startY) > DRAG_SLOP_PX;
      if (!moving) return;
      const target = dragTarget({
        rack,
        items,
        item: device.item,
        gear: device.def.gear,
        grid,
        startY: cur.startY,
        y: p.y,
        x: p.x,
      });
      if (target) {
        const where = uRange(target.mount.u, device.def.gear.u);
        say(target.fit.ok ? `${where} is free.` : fitSentence(target.fit));
      }
      set({ ...cur, moving: true, y: p.y, target });
    },
    [svg, rack, items, grid, set, say],
  );

  const end = useCallback(
    (e: PointerEvent<SVGSVGElement>, cancelled: boolean) => {
      const cur = live.current;
      const device = dev.current;
      if (svg.current?.hasPointerCapture(e.pointerId))
        svg.current.releasePointerCapture(e.pointerId);
      dev.current = null;
      set(null);
      if (!cur || !device) return;
      if (!cur.moving) {
        useRackUi.getState().select(cur.id); // a press that did not move is a tap
        return;
      }
      const t = cur.target;
      if (cancelled || !t || !t.moved) return;
      if (!t.fit.ok) return say(fitSentence(t.fit));
      const { u, slot } = t.mount;
      const done = rackEdit((p) =>
        moveGear(p, cur.id, { u, ...(slot === undefined ? {} : { slot }) }),
      );
      say(done ? `Moved to ${uRange(u, device.def.gear.u)}.` : 'That could not be moved.');
    },
    [svg, set, say],
  );

  useEffect(() => {
    if (!drag) return undefined;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      ev.stopPropagation();
      dev.current = null;
      set(null);
      say('Move cancelled.');
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [drag, set, say]);

  // a rack that changes under a drag (undo, another tab's save) drops it
  useEffect(
    () => useStore.subscribe((s, p) => s.plan !== p.plan && live.current?.moving && set(null)),
    [set],
  );

  return {
    drag,
    begin,
    onPointerMove: move,
    onPointerUp: (e: PointerEvent<SVGSVGElement>) => end(e, false),
    onPointerCancel: (e: PointerEvent<SVGSVGElement>) => end(e, true),
  };
}
