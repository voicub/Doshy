'use client';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  type FocusEvent,
  type KeyboardEvent,
  type RefObject,
} from 'react';
import { useEditUi } from '@/features/plan-editor/application/edit.store';
import { useStore } from '@/features/plans/application/plans.store';

/** The rail reserves room for the sheets and the 3D view (--tools-h on <html>): its height when it is the strip above the mode bar (a portrait phone), nothing when it is a column. */
export function useToolsHeight(ref: RefObject<HTMLElement | null>, on: boolean, strip: boolean) {
  useEffect(() => {
    if (!on) return;
    const root = document.documentElement;
    const set = () =>
      root.style.setProperty('--tools-h', `${strip ? (ref.current?.offsetHeight ?? 0) : 0}px`);
    set();
    const ro = new ResizeObserver(set);
    if (ref.current) ro.observe(ref.current);
    return () => {
      ro.disconnect();
      root.style.removeProperty('--tools-h');
    };
  }, [on, ref, strip]);
}

type PanelRules = { on: boolean; catalog: boolean; left: boolean; onCloseLeft: () => void };

/** Compact screens, one panel at a time: a tap on another piece hides the inspector; opening a left panel or the catalog closes it (and the tool panels). */
export function useOnePanelRules({ on, catalog, left, onCloseLeft }: PanelRules) {
  const view = useStore((s) => s.view);
  const tool = useStore((s) => s.tool);
  const sel = useStore((s) => s.sel);
  const inspectorOpen = useEditUi((s) => s.inspectorOpen);
  useEffect(() => {
    if (on) useEditUi.getState().set({ inspectorOpen: false });
  }, [on, sel?.type, sel?.id, view]);
  const autoPanel =
    tool === 'paint' || ((tool === 'garden' || tool === 'lines') && view === 'plan');
  const inspectorShown = !!sel && (view === 'ha' || inspectorOpen);
  useEffect(() => {
    if (!on || !(catalog || left)) return;
    const s = useStore.getState();
    useEditUi.getState().set({ inspectorOpen: false });
    if (s.view === 'ha') s.select(null);
    if (autoPanel) s.setTool('select');
  }, [on, catalog, left, autoPanel]);
  useEffect(() => {
    if (on && (inspectorShown || autoPanel) && (catalog || left)) onCloseLeft();
  }, [on, inspectorShown, autoPanel, catalog, left, onCloseLeft]);
}

const NEXT: Record<string, 1 | -1> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };

/**
 * One tab stop for the whole rail (the tool that is on, else the first), arrow keys move between its buttons, Home and End jump to the ends: the toolbar pattern.
 * The buttons carry `data-rail`. Returns the handlers for the rail's element.
 */
export function useRovingRail(root: RefObject<HTMLElement | null>) {
  const current = useRef<Element | null>(null);
  const buttons = () => [
    ...(root.current?.querySelectorAll<HTMLButtonElement>('button[data-rail]') ?? []),
  ];
  useLayoutEffect(() => {
    const all = buttons();
    const usable = all.filter((b) => !b.disabled);
    const keep =
      usable.find((b) => b === current.current) ??
      usable.find((b) => b.classList.contains('on')) ??
      usable[0];
    for (const b of all) b.tabIndex = b === keep ? 0 : -1;
  });
  return {
    onFocus: (e: FocusEvent<HTMLElement>) => {
      if (e.target instanceof HTMLButtonElement && e.target.hasAttribute('data-rail')) {
        current.current = e.target;
        for (const b of buttons()) b.tabIndex = b === e.target ? 0 : -1;
      }
    },
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      if (!(e.target instanceof HTMLButtonElement) || !e.target.hasAttribute('data-rail')) return;
      const usable = buttons().filter((b) => !b.disabled);
      const at = usable.indexOf(e.target);
      const to =
        e.key === 'Home'
          ? 0
          : e.key === 'End'
            ? usable.length - 1
            : NEXT[e.key]
              ? Math.max(0, Math.min(usable.length - 1, at + NEXT[e.key]))
              : -1;
      if (to < 0) return;
      e.preventDefault();
      usable[to]?.focus();
    },
  };
}
