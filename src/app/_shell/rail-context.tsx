'use client';
import {
  ArrowClockwiseIcon,
  CheckIcon,
  SelectionPlusIcon,
  SlidersHorizontalIcon,
  XIcon,
  type Icon,
} from '@phosphor-icons/react';
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { useEditUi } from '@/features/plan-editor/application/edit.store';
import { useFlowUi } from '@/features/plan-editor/application/flow-ui.store';
import { useFreeArea } from '@/features/plan-editor/application/use-free-area';
import { severalIconOnly, touchHint } from '@/features/plan-editor/domain/edit-hints.utils';
import { pickBridge } from '@/features/plan-editor/domain/pick-bridge.utils';
import QuickToolbar from '@/features/plan-editor/presentation/edit/quick-toolbar';
import LinkProgressChip from '@/features/devices/presentation/link-progress-chip';
import NudgePad from '@/features/plan-editor/presentation/nudge-pad';
import { setAdding, useMultiSel } from '@/features/plan-editor/application/multi-select.store';
import { useStore } from '@/features/plans/application/plans.store';
import './rail-context.css';

const NUDGE_PAD_W = 148; // the arrows sit at the right end of the free area: the bar keeps clear of them
const DRAWING = new Set(['wall', 'lines', 'ruler', 'annotate']); // tools that go on until told to stop: a finger has no Esc key or double click

/** The window size in css px (the stage fills the screen). */
function useWindowSize() {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const on = () => setSize({ w: innerWidth, h: innerHeight });
    on();
    addEventListener('resize', on);
    return () => removeEventListener('resize', on);
  }, []);
  return size;
}

/** The height of the context bar on <html> (--ctx-h), so the option bars of the drawing tools sit above it. */
function useContextHeight(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = document.documentElement;
    const el = ref.current;
    if (!el) return;
    const set = () => root.style.setProperty('--ctx-h', `${el.offsetHeight + 16}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty('--ctx-h');
    };
  }, [ref]);
}

/** One finger-sized button of the context bar: icon and word. */
function CtxButton({
  label,
  icon: Ico,
  primary,
  active,
  disabled,
  iconOnly,
  onClick,
}: {
  label: string;
  icon: Icon;
  primary?: boolean;
  active?: boolean;
  disabled?: boolean;
  /** Just the icon (the label stays as the accessible name): for a button that must not push its neighbours off a narrow strip. */
  iconOnly?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`rc-btn${primary ? ' primary' : ''}`}
      aria-pressed={active}
      aria-label={iconOnly ? label : undefined}
      title={iconOnly ? label : undefined}
      disabled={disabled}
      onClick={onClick}
    >
      <Ico size={20} aria-hidden />
      {!iconOnly && <span>{label}</span>}
    </button>
  );
}

/** Placing a piece from the catalog with a finger: the piece waits as a ghost, a tap on the floor moves it, Place puts it down. */
function PlaceActions({ kind }: { kind: string }) {
  const ghost = useEditUi((s) => s.ghost);
  const stop = () => {
    useStore.getState().setTool('select');
    useEditUi.getState().set({ ghost: null, placeRot: 0 });
  };
  const turn = () => {
    const ui = useEditUi.getState();
    const placeRot = (ui.placeRot + 90) % 360;
    ui.set({ placeRot, ghost: ui.ghost && { ...ui.ghost, rot: placeRot } });
  };
  return (
    <>
      <CtxButton label="Cancel" icon={XIcon} onClick={stop} />
      <CtxButton label="Turn" icon={ArrowClockwiseIcon} onClick={turn} />
      <CtxButton
        label={ghost?.blocked ? 'Place nearby' : 'Place'}
        icon={CheckIcon}
        primary
        disabled={!ghost}
        onClick={() => pickBridge.confirmPlace?.()}
      />
      <span className="rc-what">{CATALOG[kind]?.label}</span>
    </>
  );
}

/** "Select several" for a finger: while it is on, a tap on a piece adds it to the selection or takes it out; tap again (Done) to go back to one piece at a time. */
function SeveralButton({ selected }: { selected: boolean }) {
  const adding = useMultiSel((s) => s.adding);
  return (
    <CtxButton
      label={adding ? 'Done' : 'Select several'}
      icon={adding ? CheckIcon : SelectionPlusIcon}
      primary={adding}
      active={adding}
      iconOnly={severalIconOnly(selected, adding)}
      onClick={() => setAdding(!adding)}
    />
  );
}

/**
 * What the thing being done needs besides the rail, for a finger and for a screen with no hint line of its own: the one line of help, "Done" for a wall or a line that goes on
 * until told to stop, Cancel / Turn / Place while a piece waits to be put down, the quick buttons of the selected piece, the Link progress chip and, on compact layouts, the
 * "Edit" that opens the inspector sheet (a tap on a piece must not cover the canvas by itself). Nothing here on a screen with a mouse: its 3D view draws its own hint.
 */
export default function RailContext({
  compact,
  onEdit,
  onJump,
}: {
  compact: boolean;
  onEdit: () => void;
  onJump: (entityId: string) => void;
}) {
  const view = useStore((s) => s.view);
  const tool = useStore((s) => s.tool);
  const selected = useStore((s) => s.sel !== null);
  const itemSel = useStore((s) => s.view === 'furniture' && s.sel?.type === 'item');
  const gesture = useEditUi((s) => s.gesture);
  const pass = useEditUi((s) => s.passThrough);
  const inspectorOpen = useEditUi((s) => s.inspectorOpen);
  const connect = useFlowUi((s) => s.on);
  const adding = useMultiSel((s) => s.adding);
  const several = useMultiSel((s) => s.ids.length > 1);
  const win = useWindowSize();
  const bar = useRef<HTMLDivElement>(null);
  useContextHeight(bar);
  const { free } = useFreeArea(win.w, win.h);
  const placing = tool.startsWith('add:');
  const quick = itemSel && tool === 'select';
  const editable = compact && selected && view !== 'ha' && !placing && tool === 'select';

  const text = touchHint({
    view: view === 'plan' || view === 'ha' ? view : 'furniture',
    tool,
    placingLabel: placing ? CATALOG[tool.slice(4)]?.label : undefined,
    selected,
    gesture: gesture?.mode ?? null,
    connect,
    passThrough: pass,
    adding,
    several,
  });
  const actions: ReactNode =
    view === 'plan' && DRAWING.has(tool) ? (
      <CtxButton
        label="Done"
        icon={CheckIcon}
        primary
        onClick={() => window.dispatchEvent(new CustomEvent('housey:finish-draw'))}
      />
    ) : view === 'furniture' && placing ? (
      <PlaceActions kind={tool.slice(4)} />
    ) : view === 'furniture' && tool === 'select' ? (
      <>
        <SeveralButton selected={quick} />
        {quick && <QuickToolbar docked />}
      </>
    ) : view === 'ha' ? (
      <LinkProgressChip onJump={onJump} />
    ) : null;

  return (
    <>
      <div
        className="rc-nudge hud"
        style={{ right: win.w - free.x1 + 8, bottom: win.h - free.y1 + 8 }}
      >
        {!placing && <NudgePad />}
      </div>
      <div
        ref={bar}
        className="rail-context"
        style={{
          left: free.x0 + 8,
          bottom: win.h - free.y1 + 8,
          maxWidth: Math.max(160, free.x1 - free.x0 - 16 - NUDGE_PAD_W),
        }}
      >
        <p className="rc-hint hud" role="status">
          {text}
        </p>
        {(actions || editable) && (
          <div className="rc-row hud" role="group" aria-label="Actions for what you are doing">
            {actions}
            {editable && (
              <CtxButton
                label="Edit"
                icon={SlidersHorizontalIcon}
                primary
                active={inspectorOpen}
                onClick={onEdit}
              />
            )}
          </div>
        )}
      </div>
    </>
  );
}
