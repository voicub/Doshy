'use client';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CopyIcon,
  DotsSixVerticalIcon,
  PlusIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import { useEffect, useId, useRef, useState } from 'react';
import {
  MAX_TAB_NAME,
  MAX_TABS,
  type MobileDashboard,
  type MobileTab,
} from '@/features/mobile/domain/mobile-dashboard.model';
import { LAYOUT_CHOICES } from '@/features/mobile/domain/mobile-config-choices.utils';
import {
  addTab,
  canAddTab,
  duplicateTab,
  editTab,
  moveTab,
  newTab,
  removeTab,
} from '@/features/mobile/domain/mobile-tabs.utils';
import { tabIcon } from '@/features/mobile/domain/mobile-tab-icons.utils';
import MobileIconPicker from './mobile-icon-picker';
import MonoLabel from '@/core/components/ui/mono-label';
import { useEchoText } from '@/core/hooks/use-echo-text';

const TAB_DRAG = 'application/x-doshy-tab';
type Patch = Partial<Pick<MobileDashboard, 'tabs' | 'layout'>>;

function Row({
  tab,
  i,
  last,
  open,
  onOpen,
  onEdit,
  onMove,
  onDuplicate,
  onRemove,
  canDuplicate,
  canRemove,
  drag,
}: {
  tab: MobileTab;
  i: number;
  last: boolean;
  open: boolean;
  canDuplicate: boolean;
  canRemove: boolean;
  /** drag-to-reorder: which row is lifted, which is under it, and the handlers (the grip is the only part that lifts) */
  drag: {
    lifted: boolean;
    over: 'before' | 'after' | undefined;
    onStart: () => void;
    onOver: () => void;
    onDrop: () => void;
    onEnd: () => void;
  };
  onOpen: () => void;
  onEdit: (p: { name?: string; icon?: string }) => void;
  onMove: (to: number) => void;
  onDuplicate: () => void;
  onRemove: () => void;
}) {
  const id = useId();
  const [name, setName] = useEchoText(tab.name);
  const Glyph = tabIcon(tab.icon);
  const n = tab.cards.length;
  return (
    <li
      className="mc-tabrow"
      data-dragging={drag.lifted}
      data-over={drag.over}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes(TAB_DRAG)) {
          e.preventDefault();
          drag.onOver();
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        drag.onDrop();
      }}
    >
      <div className="mc-tabrow-main">
        <span
          className="mc-grip"
          draggable
          aria-hidden
          title="Drag to reorder"
          onDragStart={(e) => {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData(TAB_DRAG, tab.id);
            drag.onStart();
          }}
          onDragEnd={drag.onEnd}
        >
          <DotsSixVerticalIcon size={18} />
        </span>
        <button
          type="button"
          className="mc-glyph mc-tabicon"
          aria-expanded={open}
          aria-controls={`${id}-icons`}
          aria-label={`Icon of ${tab.name}`}
          title="Change the icon"
          onClick={onOpen}
        >
          <Glyph size={20} aria-hidden />
        </button>
        <div className="field mc-tabname">
          <label htmlFor={id} className="sr-only">{`Name of tab ${i + 1}`}</label>
          <input
            id={id}
            value={name}
            maxLength={MAX_TAB_NAME}
            aria-invalid={name.trim() === ''}
            onChange={(e) => {
              setName(e.target.value);
              onEdit({ name: e.target.value });
            }}
          />
          <small className="field-note">{`${n} ${n === 1 ? 'card' : 'cards'}`}</small>
        </div>
        <span className="mc-move">
          <button
            type="button"
            className="icon-btn"
            aria-label={`Move ${tab.name} up`}
            disabled={i === 0}
            onClick={() => onMove(i - 1)}
          >
            <ArrowUpIcon size={16} aria-hidden />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label={`Move ${tab.name} down`}
            disabled={last}
            onClick={() => onMove(i + 1)}
          >
            <ArrowDownIcon size={16} aria-hidden />
          </button>
        </span>
      </div>
      {open && (
        <div id={`${id}-icons`}>
          <MobileIconPicker
            value={tab.icon}
            label={`Icon of ${tab.name}`}
            onPick={(icon) => onEdit({ icon })}
          />
        </div>
      )}
      <div className="mc-actions">
        <button type="button" className="btn" disabled={!canDuplicate} onClick={onDuplicate}>
          <CopyIcon size={14} aria-hidden />
          Duplicate
        </button>
        <button type="button" className="btn danger" disabled={!canRemove} onClick={onRemove}>
          <TrashIcon size={14} aria-hidden />
          Remove
        </button>
      </div>
    </li>
  );
}

/**
 * Tabs: add, rename, icon, order (the buttons move a tab one place; the order here is the order of the bar), duplicate and remove. Removing is never asked about:
 * the notice says what went and Undo (also the editor's own Undo) brings it back with its cards. The last tab cannot be removed. Also the choice between Tabs and Side by side.
 */
export default function MobileTabsPane({
  tabs,
  layout,
  onChange,
  onUndo,
  onPick,
}: {
  tabs: readonly MobileTab[];
  layout: MobileDashboard['layout'];
  onChange: (p: Patch) => void;
  onUndo: () => void;
  onPick: (id: string) => void;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [gone, setGone] = useState<{ name: string; cards: number } | null>(null);
  useEffect(() => {
    if (!gone) return;
    const t = setTimeout(() => setGone(null), 10_000);
    return () => clearTimeout(t);
  }, [gone]);
  const from = useRef<number | null>(null); // the lifted row, in a ref too: drag events can follow each other faster than a render
  const [lifted, setLifted] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const endDrag = () => {
    from.current = null;
    setLifted(null);
    setOver(null);
  };
  const total = tabs.reduce((n, t) => n + t.cards.length, 0);
  return (
    <div className="mc-settings">
      <div className="mc-size" role="radiogroup" aria-label="Layout">
        <MonoLabel>When there are several tabs</MonoLabel>
        <div className="mc-seg">
          {LAYOUT_CHOICES.map((o) => (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={layout === o.value}
              title={o.hint}
              onClick={() => onChange({ layout: o.value })}
            >
              {o.label}
            </button>
          ))}
        </div>
        <small className="field-note">{LAYOUT_CHOICES.find((o) => o.value === layout)?.hint}</small>
      </div>
      <MonoLabel>{`Tabs (${tabs.length} of ${MAX_TABS})`}</MonoLabel>
      <ol className="mc-tablist" aria-label="Tabs">
        {tabs.map((t, i) => (
          <Row
            key={t.id}
            tab={t}
            i={i}
            last={i === tabs.length - 1}
            open={openId === t.id}
            canDuplicate={canAddTab(tabs) && duplicateTab(tabs, t.id) !== tabs}
            canRemove={tabs.length > 1}
            drag={{
              lifted: lifted === i,
              over:
                over === i && lifted !== null && lifted !== i
                  ? lifted < i
                    ? 'after'
                    : 'before'
                  : undefined,
              onStart: () => {
                from.current = i;
                setLifted(i);
              },
              onOver: () => setOver(i),
              onDrop: () => {
                if (from.current !== null && from.current !== i)
                  onChange({ tabs: moveTab(tabs, from.current, i) });
                endDrag();
              },
              onEnd: endDrag,
            }}
            onOpen={() => setOpenId(openId === t.id ? null : t.id)}
            onEdit={(p) => onChange({ tabs: editTab(tabs, t.id, p) })}
            onMove={(to) => onChange({ tabs: moveTab(tabs, i, to) })}
            onDuplicate={() => onChange({ tabs: duplicateTab(tabs, t.id) })}
            onRemove={() => {
              setGone({ name: t.name, cards: t.cards.length });
              onChange({ tabs: removeTab(tabs, t.id) });
            }}
          />
        ))}
      </ol>
      {tabs.length === 1 && (
        <p className="hint">
          A dashboard always keeps one tab. With a single tab the bar is hidden on the phone.
        </p>
      )}
      {gone && (
        <div className="mc-undo" role="status">
          <span>{`Removed the tab "${gone.name}"${gone.cards ? ` and its ${gone.cards} ${gone.cards === 1 ? 'card' : 'cards'}` : ''}.`}</span>
          <button
            type="button"
            className="btn"
            onClick={() => {
              onUndo();
              setGone(null);
            }}
          >
            Undo
          </button>
        </div>
      )}
      <button
        type="button"
        className="btn primary mc-add"
        disabled={!canAddTab(tabs)}
        onClick={() => {
          const t = newTab(tabs);
          onChange({ tabs: addTab(tabs, t) });
          onPick(t.id);
          setOpenId(t.id);
        }}
      >
        <PlusIcon size={14} aria-hidden />
        Add a tab
      </button>
      <p className="hint">{`${total} cards in all. Drag a card onto a tab on the Cards page, or pick its tab in the card's settings, to move it.`}</p>
    </div>
  );
}
