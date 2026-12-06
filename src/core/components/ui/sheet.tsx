'use client';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type RefObject,
} from 'react';
import { insetOf } from '@/core/lib/view-inset.utils';
import {
  afterDrag,
  orderDetents,
  startDetent,
  stepDetent,
  TAP_PX,
  tapGrows,
  type SheetState,
} from '@/core/utils/sheet.utils';
import { useInsets } from '@/core/lib/view-inset.store';
import { isTypingTarget } from '@/core/utils/is-typing-target.utils';
import { escapeTaken } from '@/core/utils/escape-claim.utils';
import './sheet.css';

/** Panels that turn into sheets on compact screens (sheet.css styles the same list). A panel can opt in with the `sheet` class. */
const SHEET = '.drawer, .inspector, .flow-panel, .sheet';

/** The mounted sheets that can be closed, oldest first: the newest one answers Esc. */
const mounted: string[] = [];

/** Props of the drag handle: the label of what a tap does next, and the pointer and keyboard handlers. */
type SheetGrabProps = {
  label: string;
  expanded: boolean;
  onPointerDown: (e: PointerEvent<HTMLButtonElement>) => void;
  onPointerUp: (e: PointerEvent<HTMLButtonElement>) => void;
  onPointerCancel: () => void;
  onClick: (e: MouseEvent<HTMLButtonElement>) => void;
  onKeyDown: (e: ReactKeyboardEvent<HTMLButtonElement>) => void;
};

/** Which stops a sheet has and where it opens. Without options: peek and full, opening at peek. */
export type SheetOptions = { detents?: readonly SheetState[]; initial?: SheetState };

/**
 * Compact screens (data-vp tiny and small): the editing panels are bottom sheets in portrait (peek = the canvas stays visible, half = a middle stop, full = long forms) and a right-hand side sheet in landscape.
 * `HudPanel` calls this for every panel; on bigger screens nothing changes. Returns the sheet state for `data-sheet`, a ref for the panel and the handle's props.
 */
export function useSheet(
  onClose?: () => void,
  { detents, initial }: SheetOptions = {},
): {
  ref: RefObject<HTMLElement | null>;
  state: SheetState;
  grab: SheetGrabProps;
} {
  const ref = useRef<HTMLElement>(null);
  const id = useId();
  const ordered = orderDetents(detents);
  const [state, setState] = useState<SheetState>(() => startDetent(ordered, initial));
  const from = useRef<number | null>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose; // the Esc listener below keeps its place in `mounted` while a caller passes a new function each render
  });
  const hasClose = !!onClose;
  const tiny = () =>
    document.documentElement.dataset.vp !== 'regular' && !!ref.current?.matches(SHEET);

  // tell the 3D view how much of the canvas this panel covers, so the scene stays in what is left
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      if (!tiny()) return useInsets.getState().clear(id);
      const r = el.getBoundingClientRect();
      useInsets.getState().report(id, insetOf(r, innerWidth, innerHeight));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    addEventListener('resize', measure);
    measure();
    const t = setTimeout(measure, 350); // after the slide-in
    return () => {
      ro.disconnect();
      clearTimeout(t);
      removeEventListener('resize', measure);
      useInsets.getState().clear(id);
    };
  }, [id, state]);

  // Esc: the dashboard's panel stack (use-panel-stack.ts) closes the panel opened last and marks the key used. A sheet is only the fallback for a panel the stack does not
  // track: it leaves the key to the stack when the stack claims it (escape-claim.utils.ts), waits until the event has finished (setTimeout), closes itself only if nobody
  // used the key, and only the newest mounted sheet answers. One Esc closes one thing.
  useEffect(() => {
    if (!hasClose) return;
    mounted.push(id);
    const on = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || escapeTaken(e) || !tiny() || mounted.at(-1) !== id) return;
      if (isTypingTarget(e.target)) return;
      setTimeout(() => {
        if (!e.defaultPrevented) close.current?.();
      });
    };
    addEventListener('keydown', on);
    return () => {
      removeEventListener('keydown', on);
      mounted.splice(mounted.indexOf(id), 1);
    };
  }, [id, hasClose]);

  const set = (next: SheetState | 'close') => (next === 'close' ? onClose?.() : setState(next));
  const grab: SheetGrabProps = {
    label: tapGrows(state, ordered) ? 'Make this panel bigger' : 'Make this panel smaller',
    expanded: state !== ordered[0],
    onPointerDown: (e) => {
      from.current = e.clientY;
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerUp: (e) => {
      if (from.current === null) return;
      const dy = e.clientY - from.current;
      from.current = null;
      set(afterDrag(state, Math.abs(dy) < TAP_PX ? 0 : dy, ordered));
    },
    onPointerCancel: () => void (from.current = null),
    // a click with no pointer (Enter or Space on the focused handle) does what a tap does; the arrows step one detent
    onClick: (e) => {
      if (e.detail === 0) set(afterDrag(state, 0, ordered));
    },
    onKeyDown: (e) => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      setState(stepDetent(state, e.key === 'ArrowUp' ? 1 : -1, ordered));
    },
  };
  return { ref, state, grab };
}

/** The drag handle at the top of a sheet. Only portrait compact screens show it (sheet.css); a tap, a swipe or the keyboard changes the detent. */
export function SheetGrab({ grab }: { grab: SheetGrabProps }) {
  const { label, expanded, ...handlers } = grab;
  return (
    <button
      type="button"
      className="sheet-grab"
      aria-label={label}
      aria-expanded={expanded}
      {...handlers}
    >
      <i aria-hidden />
    </button>
  );
}
