'use client';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CaretDownIcon,
  CopyIcon,
  LinkIcon,
  PencilSimpleIcon,
  PlusIcon,
  TrashIcon,
  ArrowSquareOutIcon,
} from '@phosphor-icons/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MAX_MOBILE, type MobileSummary } from '@/features/mobile/domain/mobile-dashboard.model';
import { mobilePath } from '@/features/mobile/domain/mobile-view.utils';
import { useMobile } from '@/features/mobile/application/mobile-dashboards.store';
import { agoText } from '@/features/plans/domain/plan-labels.utils';
import { Confirm } from '@/core/components/ui/data-bits';
import MobileLink from './mobile-link';
import { PlanGlyph } from '@/features/plans/presentation/plan-glyph';

const UNDO_MS = 10_000;

function Row({
  icon,
  label,
  onClick,
  disabled,
  danger,
}: {
  icon: ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <li>
      <button
        type="button"
        className={`pc-act ${danger ? 'danger' : ''}`}
        disabled={disabled}
        onClick={onClick}
      >
        {icon}
        {label}
      </button>
    </li>
  );
}

/** One dashboard: its name and numbers, Edit, Open, and under More everything else. */
function Item({
  d,
  first,
  last,
  busy,
  onEdit,
  onAction,
}: {
  d: MobileSummary;
  first: boolean;
  last: boolean;
  busy: boolean;
  onEdit: () => void;
  onAction: (what: 'duplicate' | 'up' | 'down' | 'delete') => void;
}) {
  const [more, setMore] = useState(false);
  const [asking, setAsking] = useState(false);
  const [link, setLink] = useState(false);
  const panel = `mc-more-${d.id}`;
  const cards = `${d.cards} ${d.cards === 1 ? 'card' : 'cards'}`;
  return (
    <li className="pc mc-item">
      <div className="mc-item-main">
        <span className="mc-glyph">
          <PlanGlyph icon={d.icon} color="" size={22} />
        </span>
        <div className="pc-text">
          <h3 className="pc-name">{d.name}</h3>
          <p className="pc-meta">
            {[cards, d.rev > 0 ? `edited ${agoText(d.updatedAt)}` : '']
              .filter(Boolean)
              .join(' \u00b7 ')}
          </p>
        </div>
      </div>
      <div className="pc-bar">
        <button type="button" className="btn primary" onClick={onEdit}>
          <PencilSimpleIcon size={14} aria-hidden />
          Edit
        </button>
        <a className="btn" href={mobilePath(d.id)} target="_blank" rel="noreferrer">
          <ArrowSquareOutIcon size={14} aria-hidden />
          Open<span className="sr-only"> in a new tab</span>
        </a>
        <button
          type="button"
          className="btn"
          aria-expanded={more}
          aria-controls={panel}
          aria-label={`More for ${d.name}`}
          onClick={() => setMore(!more)}
        >
          More
          <CaretDownIcon size={12} aria-hidden className="pc-caret" />
        </button>
      </div>
      {more && (
        <ul id={panel} className="pc-acts" aria-label={`${d.name}: more`}>
          <Row
            icon={<LinkIcon size={16} aria-hidden />}
            label={link ? 'Hide the link' : 'Link and Add to Home Screen'}
            onClick={() => setLink(!link)}
          />
          <Row
            icon={<CopyIcon size={16} aria-hidden />}
            label="Duplicate"
            onClick={() => onAction('duplicate')}
            disabled={busy}
          />
          <Row
            icon={<ArrowUpIcon size={16} aria-hidden />}
            label="Move up"
            onClick={() => onAction('up')}
            disabled={busy || first}
          />
          <Row
            icon={<ArrowDownIcon size={16} aria-hidden />}
            label="Move down"
            onClick={() => onAction('down')}
            disabled={busy || last}
          />
          <Row
            icon={<TrashIcon size={16} aria-hidden />}
            label="Delete"
            danger
            onClick={() => setAsking(true)}
            disabled={busy}
          />
        </ul>
      )}
      {more && link && <MobileLink id={d.id} />}
      {asking && (
        <Confirm
          label={`Delete ${d.name}`}
          text={`Delete "${d.name}" (${cards})? You can bring it back right afterwards with Undo.`}
          yes="Delete dashboard"
          onYes={() => {
            setAsking(false);
            onAction('delete');
          }}
          onNo={() => setAsking(false)}
        />
      )}
    </li>
  );
}

/** Every mobile dashboard, with New. Deleting asks first, and Undo stays for ten seconds. */
export default function MobileConfigList({
  onEdit,
  onNew,
}: {
  onEdit: (id: number) => void;
  onNew: () => void;
}) {
  const list = useMobile((s) => s.list);
  const error = useMobile((s) => s.error);
  const [busy, setBusy] = useState(false);
  const [undo, setUndo] = useState<{ id: number; name: string } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    void useMobile.getState().actions.init();
    return () => clearTimeout(timer.current);
  }, []);

  const items = list ?? [];
  const full = items.length >= MAX_MOBILE;

  const act = async (d: MobileSummary, i: number, what: 'duplicate' | 'up' | 'down' | 'delete') => {
    const m = useMobile.getState().actions;
    setBusy(true);
    try {
      if (what === 'duplicate') await m.duplicate(d.id);
      else if (what === 'delete') {
        const undoId = await m.remove(d.id);
        if (undoId !== null) {
          setUndo({ id: undoId, name: d.name });
          clearTimeout(timer.current);
          timer.current = window.setTimeout(() => setUndo(null), UNDO_MS);
        }
      } else {
        const ids = items.map((x) => x.id);
        const j = what === 'up' ? i - 1 : i + 1;
        [ids[i], ids[j]] = [ids[j], ids[i]];
        await m.reorder(ids);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mc-pane">
      {(list === null || items.length > 0) && (
        <div className="mc-top">
          <button type="button" className="btn primary" disabled={full} onClick={onNew}>
            <PlusIcon size={14} aria-hidden />
            New mobile dashboard
          </button>
          {full && (
            <p className="hint">{`You have ${MAX_MOBILE} mobile dashboards, the most Doshy keeps. Delete one to make room.`}</p>
          )}
        </div>
      )}
      {undo && (
        <div className="mc-undo" role="status">
          <span>{`"${undo.name}" deleted.`}</span>
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              setUndo(null);
              void useMobile.getState().actions.undelete(undo.id);
            }}
          >
            Undo
          </button>
        </div>
      )}
      {error && (
        <p className="field-note warn" role="alert">
          {error}
        </p>
      )}
      {list === null ? (
        <p className="hint" role="status">
          Loading your mobile dashboards...
        </p>
      ) : items.length === 0 ? (
        <section className="pm-invite" aria-label="Create a mobile dashboard">
          <b>Make a dashboard for your phone</b>
          <p>
            A grid of cards (lights, rooms, climate, scenes, cameras and more) with live states and
            one-tap controls. It is fast on a phone and on a wall display, and has no 3D. Start from
            a template and change anything.
          </p>
          <button type="button" className="btn primary" onClick={onNew}>
            <PlusIcon size={14} aria-hidden />
            Create the first one
          </button>
        </section>
      ) : (
        <ul className="mc-grid" aria-label="Mobile dashboards">
          {items.map((d, i) => (
            <Item
              key={d.id}
              d={d}
              first={i === 0}
              last={i === items.length - 1}
              busy={busy}
              onEdit={() => onEdit(d.id)}
              onAction={(what) => void act(d, i, what)}
            />
          ))}
        </ul>
      )}
      <section className="pm-notes" aria-label="How mobile dashboards work">
        <p>
          <b>Open on a phone.</b> Each dashboard has its own link. Under More, copy it and add it to
          the Home Screen so it opens like an app.
        </p>
        <p>
          <b>In Home Assistant.</b> The Doshy integration can show any of them, and your 3D plans,
          as sidebar entries. Choose them in its settings.
        </p>
      </section>
    </div>
  );
}
