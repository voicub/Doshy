'use client';
import { useEffect, type RefObject } from 'react';
import { useInsets } from '@/core/lib/view-inset.store';
import { insetOf, type Insets } from '@/core/lib/view-inset.utils';

const HUD_EDGE = 24; // the regular layout floats its rail and drawers 20 px off the edge: that close counts as docked
const PANELS = '.app .hud.drawer, .app .hud.inspector';
const SETTLE_MS = 350; // after a panel's slide-in

const same = (a: Insets | undefined, b: Insets) =>
  !!a && a.left === b.left && a.right === b.right && a.top === b.top && a.bottom === b.bottom;

/**
 * Tells the 3D view and the plan what the editing chrome covers, so the picture stays centred in what is left and a selected piece is brought out from behind a panel:
 * the tool rail on every layout, and on the regular layout also the left drawers (catalog, entities, building ...) and the right inspector. On compact layouts the sheets report
 * themselves (src/core/components/ui/sheet.tsx). Reports are cleared when `on` turns false (Live has no rail) and on unmount.
 */
export function useEditorInsets(rail: RefObject<HTMLElement | null>, on: boolean, regular: boolean) {
  useEffect(() => {
    if (!on) return;
    const edge = regular ? HUD_EDGE : 2;
    const store = useInsets.getState();
    const watched = new Set<Element>();
    let reported: string[] = [];
    let settle: number | undefined;
    const ro = new ResizeObserver(() => measure());

    function measure() {
      const found: [string, Element][] = [];
      if (rail.current) found.push(['editor:rail', rail.current]);
      if (regular)
        document.querySelectorAll(PANELS).forEach((el, i) => found.push([`editor:panel${i}`, el]));
      for (const [id, el] of found) {
        const next = insetOf(el.getBoundingClientRect(), innerWidth, innerHeight, edge);
        if (!same(useInsets.getState().reports[id], next)) store.report(id, next);
        if (!watched.has(el)) {
          watched.add(el);
          ro.observe(el);
        }
      }
      const ids = found.map(([id]) => id);
      for (const id of reported) if (!ids.includes(id)) store.clear(id);
      reported = ids;
    }

    const chrome = document.querySelector('.chrome');
    const mo = new MutationObserver(() => {
      measure();
      clearTimeout(settle);
      settle = window.setTimeout(measure, SETTLE_MS);
    });
    if (chrome) mo.observe(chrome, { childList: true });
    addEventListener('resize', measure);
    measure();
    settle = window.setTimeout(measure, SETTLE_MS);
    return () => {
      mo.disconnect();
      ro.disconnect();
      clearTimeout(settle);
      removeEventListener('resize', measure);
      for (const id of reported) store.clear(id);
    };
  }, [rail, on, regular]);
}
