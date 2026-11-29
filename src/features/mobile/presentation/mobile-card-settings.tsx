'use client';
import { CopyIcon, TrashIcon } from '@phosphor-icons/react';
import { useId, useState } from 'react';
import { useEchoText } from '@/core/hooks/use-echo-text';
import {
  MAX_ENTITIES,
  MAX_ROOMS,
  MAX_TITLE,
  type MobileCard,
  type MobileOption,
  type MobileSummary,
  type MobileTab,
} from '@/features/mobile/domain/mobile-dashboard.model';
import {
  MOBILE_CARDS,
  cardOption,
  type CardOption,
} from '@/features/mobile/domain/mobile-cards.utils';
import { shortcutTargets, toggled } from '@/features/mobile/domain/mobile-config-text.utils';
import MobileCardLook from './mobile-card-look';
import MobileEmbedPicker from './mobile-embed-picker';
import MobileEntityMulti from './mobile-entity-multi';
import MonoLabel from '@/core/components/ui/mono-label';
import { useMobileRooms } from '@/features/mobile/application/use-mobile-rooms';

export type CardSettingsProps = {
  card: MobileCard;
  columns: number;
  planId: number | null;
  /** The dashboard being edited and the others: a Shortcuts card can open any of the others. */
  selfId: number;
  others: readonly MobileSummary[];
  /** every tab, the one this card is on, and the dashboard's own card padding (for the card's own look) */
  tabs: readonly MobileTab[];
  tabId: string;
  dashboardPad: number;
  onMoveToTab: (tabId: string) => void;
  onChange: (next: MobileCard) => void;
  onDuplicate: () => void;
  onRemove: () => void;
  /** copy this card's own look to every card of its tab (the Look section of the card) */
  onApplyLookToTab?: () => void;
};

/** A number is applied when you leave the box: applying it on every key would clamp "3" up to the minimum before "30" could be typed. */
function NumberOption({
  spec,
  value,
  onSet,
}: {
  spec: Extract<CardOption, { type: 'number' }>;
  value: number;
  onSet: (v: number) => void;
}) {
  const id = useId();
  const [text, setText] = useState(String(value));
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    setText(String(value));
  }
  const commit = () => {
    const n = Math.min(spec.max, Math.max(spec.min, Math.round(Number(text))));
    if (text.trim() === '' || !Number.isFinite(n)) return setText(String(value));
    setText(String(n));
    if (n !== value) onSet(n);
  };
  return (
    <div className="field">
      <label htmlFor={id}>
        <MonoLabel>{spec.label}</MonoLabel>
      </label>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={spec.min}
        max={spec.max}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
      />
      <small className="field-note">{`From ${spec.min} to ${spec.max}.`}</small>
    </div>
  );
}

function OptionField({
  spec,
  card,
  onSet,
}: {
  spec: CardOption;
  card: MobileCard;
  onSet: (key: string, v: MobileOption) => void;
}) {
  const id = useId();
  const value = cardOption(card, spec.key);
  if (spec.type === 'toggle')
    return (
      <label className="mc-check">
        <input
          type="checkbox"
          checked={value === true}
          onChange={(e) => onSet(spec.key, e.target.checked)}
        />
        <span>{spec.label}</span>
      </label>
    );
  if (spec.type === 'select')
    return (
      <div className="field">
        <label htmlFor={id}>
          <MonoLabel>{spec.label}</MonoLabel>
        </label>
        <select id={id} value={String(value)} onChange={(e) => onSet(spec.key, e.target.value)}>
          {spec.choices.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </div>
    );
  if (spec.type === 'number')
    return <NumberOption spec={spec} value={Number(value)} onSet={(v) => onSet(spec.key, v)} />;
  return (
    <div className="field">
      <label htmlFor={id}>
        <MonoLabel>{spec.label}</MonoLabel>
      </label>
      <textarea
        id={id}
        rows={3}
        maxLength={spec.max}
        value={String(value)}
        onChange={(e) => onSet(spec.key, e.target.value)}
      />
      <small className="field-note">{`${String(value).length} of ${spec.max} characters`}</small>
    </div>
  );
}

/** Rooms (or areas) as ticks. Nothing ticked means all of them, which the card's kind spells out in `emptyMeans`. */
function RoomTicks({
  card,
  planId,
  onChange,
}: {
  card: MobileCard;
  planId: number | null;
  onChange: (ids: string[]) => void;
}) {
  const { rooms, from, loading } = useMobileRooms(planId);
  const chosen = card.roomIds ?? [];
  if (rooms.length === 0)
    return (
      <p className="hint" role="status">
        {loading
          ? 'Loading rooms...'
          : from === 'plan'
            ? 'The linked plan has no rooms yet.'
            : 'Home Assistant has no areas yet.'}
      </p>
    );
  return (
    <fieldset className="mc-ticks">
      <legend>
        <MonoLabel>{`${from === 'plan' ? 'Rooms' : 'Areas'} (${chosen.length} of ${Math.min(rooms.length, MAX_ROOMS)})`}</MonoLabel>
      </legend>
      {rooms.map((r) => (
        <label key={r.id} className="mc-check">
          <input
            type="checkbox"
            checked={chosen.includes(r.id)}
            onChange={() => onChange(toggled(chosen, r.id))}
          />
          <span>{r.name}</span>
        </label>
      ))}
    </fieldset>
  );
}

/** Shortcut targets: the 3D home, the map, another mobile dashboard, a room. */
function LinkTicks({
  card,
  planId,
  selfId,
  others,
  onChange,
}: {
  card: MobileCard;
  planId: number | null;
  selfId: number;
  others: readonly MobileSummary[];
  onChange: (ids: string[]) => void;
}) {
  const { rooms } = useMobileRooms(planId);
  const chosen = card.roomIds ?? [];
  const targets = shortcutTargets({ selfId, others, rooms, chosen });
  return (
    <fieldset className="mc-ticks">
      <legend>
        <MonoLabel>{`Buttons (${chosen.length})`}</MonoLabel>
      </legend>
      {targets.map((t) => (
        <label key={t.token} className="mc-check">
          <input
            type="checkbox"
            checked={chosen.includes(t.token)}
            onChange={() => onChange(toggled(chosen, t.token))}
          />
          <span>{t.label}</span>
        </label>
      ))}
      {chosen.length === 0 && (
        <p className="hint">
          Tick what the buttons should open. They show in the order you tick them.
        </p>
      )}
    </fieldset>
  );
}

/** Everything one card can be told: title, width, what it shows and its kind's own options. Changes apply at once (the preview and the saving follow). */
export default function MobileCardSettings({
  card,
  columns,
  planId,
  selfId,
  others,
  tabs,
  tabId,
  dashboardPad,
  onMoveToTab,
  onChange,
  onDuplicate,
  onRemove,
  onApplyLookToTab,
}: CardSettingsProps) {
  const spec = MOBILE_CARDS[card.kind];
  const titleId = useId();
  const [title, setTitle] = useEchoText(card.title ?? '');
  // a width wider than the dashboard just means "full": offer each real width once, and keep the widest stored size for Full so it stays full if columns grow
  const widths = [...new Set(spec.sizes.map((x) => Math.min(x, columns)))];
  const widthNow = Math.min(card.size, columns);
  const storedFor = (w: number) =>
    w === columns ? Math.max(...spec.sizes.filter((x) => x >= w)) : w;
  const setOption = (key: string, v: MobileOption) =>
    onChange({ ...card, options: { ...card.options, [key]: v } });
  const emptyNote = spec.emptyMeans ? `Nothing picked shows ${spec.emptyMeans}.` : null;
  return (
    <div className="mc-settings">
      <p className="hint">{spec.hint}</p>
      <div className="field">
        <label htmlFor={titleId}>
          <MonoLabel>Title</MonoLabel>
        </label>
        <input
          id={titleId}
          value={title}
          maxLength={MAX_TITLE}
          placeholder={spec.defaultTitle}
          onChange={(e) => {
            setTitle(e.target.value);
            onChange({ ...card, title: e.target.value });
          }}
        />
      </div>
      {widths.length > 1 && (
        <div className="mc-size" role="radiogroup" aria-label="Width">
          <MonoLabel>Width</MonoLabel>
          <div className="mc-seg">
            {widths.map((w) => (
              <button
                key={w}
                type="button"
                role="radio"
                aria-checked={widthNow === w}
                aria-label={w === columns ? 'Full width' : `${w} of ${columns} columns`}
                onClick={() => onChange({ ...card, size: storedFor(w) as MobileCard['size'] })}
              >
                {w === columns ? 'Full' : `${w} of ${columns}`}
              </button>
            ))}
          </div>
        </div>
      )}
      {spec.needs === 'entities' && (
        <>
          <MobileEntityMulti
            label={spec.label}
            value={card.entities ?? []}
            domains={spec.domains ?? []}
            max={spec.maxEntities ?? MAX_ENTITIES}
            onChange={(entities) => onChange({ ...card, entities })}
          />
          {emptyNote && (card.entities?.length ?? 0) === 0 && <p className="hint">{emptyNote}</p>}
        </>
      )}
      {spec.needs === 'room' && (
        <>
          <RoomTicks
            card={card}
            planId={planId}
            onChange={(roomIds) => onChange({ ...card, roomIds })}
          />
          {emptyNote && (card.roomIds?.length ?? 0) === 0 && <p className="hint">{emptyNote}</p>}
        </>
      )}
      {spec.needs === 'links' && (
        <LinkTicks
          card={card}
          planId={planId}
          selfId={selfId}
          others={others}
          onChange={(roomIds) => onChange({ ...card, roomIds })}
        />
      )}
      {spec.needs === 'dashboard' && (
        <MobileEmbedPicker
          card={card}
          selfId={selfId}
          others={others}
          onChange={(options) => onChange({ ...card, options })}
        />
      )}
      {spec.options
        .filter(
          (o) =>
            !o.hidden &&
            !(
              card.kind === 'gauge' &&
              (o.key === 'lo' || o.key === 'hi') &&
              cardOption(card, 'zones') === 'none'
            ),
        )
        .map((o) => (
          <OptionField key={o.key} spec={o} card={card} onSet={setOption} />
        ))}
      <MobileCardLook
        card={card}
        tabs={tabs}
        tabId={tabId}
        dashboardPad={dashboardPad}
        onChange={onChange}
        onMoveToTab={onMoveToTab}
        onApplyLookToTab={onApplyLookToTab}
      />
      <div className="mc-actions">
        <button type="button" className="btn" onClick={onDuplicate}>
          <CopyIcon size={14} aria-hidden />
          Duplicate card
        </button>
        <button type="button" className="btn danger" onClick={onRemove}>
          <TrashIcon size={14} aria-hidden />
          Remove card
        </button>
      </div>
    </div>
  );
}
