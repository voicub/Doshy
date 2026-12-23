'use client';
import { ArrowLeftIcon, MagnifyingGlassIcon } from '@phosphor-icons/react';
import { useMemo, useState } from 'react';
import Eyebrow from '@/core/components/ui/eyebrow';
import type { Item } from '@/features/plans/domain/plan.model';
import { useRackUi } from '@/features/racks/application/rack-ui.store';
import { rackAdd } from '@/features/racks/application/use-rack-edit';
import type { ElevationGap } from '@/features/racks/domain/rack-elevation.utils';
import type { Face } from '@/features/racks/domain/rack-fit.utils';
import { uRange } from '@/features/racks/domain/rack-names.utils';
import { pickerGroups, type PickerRow } from '@/features/racks/domain/rack-picker.utils';
import { RAIL_OPENING_M, MINI_RAIL_M, type GearSpec } from '@/features/racks/domain/rack.model';
import { ROLE_ICON } from './rack-role-icon.utils';

const WIDTH_WORD: Record<GearSpec['width'], string> = {
  '19': '19 in',
  '10': '10 in',
  half: 'Half width',
};
const THUMB_W = 76;
const THUMB_U = 7;

/** The faceplate of a kind drawn to the scale of a 19 inch row: as wide and as tall as the piece is, with its kind icon. */
function Thumb({ gear }: { gear: GearSpec }) {
  const Icon = ROLE_ICON[gear.role];
  const w =
    gear.width === 'half'
      ? THUMB_W / 2
      : gear.width === '10'
        ? (THUMB_W * MINI_RAIL_M) / RAIL_OPENING_M
        : THUMB_W;
  const h = Math.max(1, gear.u) * THUMB_U;
  const vertical = gear.u === 0;
  return (
    <svg className="rk-thumb" viewBox={`0 0 ${THUMB_W} ${vertical ? 40 : 8 * THUMB_U}`} aria-hidden>
      <rect
        className="rk-thumb-body"
        x={vertical ? THUMB_W / 2 - 3 : (THUMB_W - w) / 2}
        y={1}
        width={vertical ? 6 : w}
        height={vertical ? 38 : h}
        rx={1.5}
      />
      {!vertical && h >= 12 && (
        <Icon
          className="rk-thumb-icon"
          x={(THUMB_W - w) / 2 + 3}
          y={1 + (h - 12) / 2}
          width={12}
          height={12}
        />
      )}
    </svg>
  );
}

function Row({ row, onPlace }: { row: PickerRow; onPlace: (r: PickerRow) => void }) {
  const g = row.def.gear;
  return (
    <li>
      <button
        type="button"
        className="rk-pick"
        aria-disabled={!row.fits}
        aria-describedby={row.fits ? undefined : `why-${row.kind}`}
        onClick={() => row.fits && onPlace(row)}
      >
        <Thumb gear={g} />
        <span className="rk-pick-main">
          <b>{row.def.label}</b>
          <small>{row.def.brand}</small>
          {!row.fits && (
            <small id={`why-${row.kind}`} className="rk-pick-why">
              {row.why}
            </small>
          )}
        </span>
        <span className="rk-pick-badges">
          <i>{g.u === 0 ? '0U' : `${g.u}U`}</i>
          <i>{WIDTH_WORD[g.width]}</i>
        </span>
      </button>
    </li>
  );
}

type Props = {
  rack: Item;
  items: readonly Item[];
  face: Face;
  /** The free run that was pressed: only what fits it is listed first. Null = the whole face. */
  gap: ElevationGap | null;
  editable: boolean;
  onClose: () => void;
  say: (text: string) => void;
};

/**
 * The equipment picker: every equipment kind of the catalog, found by words (names, brands, tags), grouped by what it is, with its size in U and its width. Pressed from a free gap it lists what
 * fits that gap and says why each other kind does not; the switch shows all of them. Placing a kind is one undo step and selects the new device so its Home Assistant links can be set at once.
 */
export default function RackPicker({ rack, items, face, gap, editable, onClose, say }: Props) {
  const [query, setQuery] = useState('');
  const [fitsOnly, setFitsOnly] = useState(true);
  const { groups, total, hidden } = useMemo(
    () => pickerGroups(rack, items, { face, gap, query, fitsOnly }),
    [rack, items, face, gap, query, fitsOnly],
  );
  const place = (row: PickerRow) => {
    if (!row.at) return;
    const at = { ...row.at, face: row.def.gear.u === 0 ? ('rear' as const) : face };
    const id = rackAdd(rack.id, row.kind, at);
    if (!id) return say('That could not be placed.');
    useRackUi.getState().select(id);
    say(
      `${row.def.label} is at ${uRange(row.at.u, row.def.gear.u)}. Link it to Home Assistant below.`,
    );
    onClose();
  };
  return (
    <section className="rkp-sec rk-picker" aria-label="Add equipment">
      <header className="rk-picker-head">
        <button type="button" className="btn ghost" onClick={onClose}>
          <ArrowLeftIcon size={14} aria-hidden /> Back to the rack
        </button>
        <Eyebrow>{gap ? `Free ${uRange(gap.u, gap.n)}, ${gap.n}U` : 'Add equipment'}</Eyebrow>
      </header>
      <label className="search rk-search-box">
        <MagnifyingGlassIcon size={14} aria-hidden />
        <input
          type="search"
          aria-label="Search equipment"
          placeholder="Switch, NAS, UPS, patch panel"
          value={query}
          autoFocus
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && query && (e.stopPropagation(), setQuery(''))}
        />
      </label>
      <label className="rk-check">
        <input type="checkbox" checked={fitsOnly} onChange={(e) => setFitsOnly(e.target.checked)} />
        <span>Only what fits{gap ? ' this gap' : ' this rack'}</span>
      </label>
      {!editable && (
        <p className="hint">Placing is off while a past moment is shown or on a read-only page.</p>
      )}
      <div className="rk-picker-list" aria-live="polite">
        {groups.map((g) => (
          <div key={g.role} className="rk-group" role="group" aria-label={g.label}>
            <Eyebrow as="h4">{g.label}</Eyebrow>
            <ul>
              {g.rows.map((r) => (
                <Row key={r.kind} row={r} onPlace={editable ? place : () => undefined} />
              ))}
            </ul>
          </div>
        ))}
        {!total && (
          <p className="hint">
            {query ? 'Nothing matches those words.' : 'Nothing fits here.'}
            {hidden > 0 && ' Turn off "Only what fits" to see why.'}
          </p>
        )}
      </div>
    </section>
  );
}
