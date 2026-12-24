'use client';
import { useId } from 'react';
import Numeral from '@/core/components/ui/numeral';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { ImportCandidate } from '@/features/racks/domain/rack-import.utils';
import { SERVICE_KIND_WORD } from '@/features/racks/domain/rack-service.utils';
import {
  chipOf,
  chipsOf,
  extrasLeft,
  kindOf,
  offerable,
  sizeOf,
  toggleExtra,
  type KindGroup,
  type RowPick,
} from '@/features/racks/domain/rack-import-view.utils';

const WIDTH_WORD = { '19': '19 in', '10': '10 in', half: 'Half width' } as const;
const CONFIDENCE = { high: 'Good match', medium: 'Likely', low: 'A guess' } as const;

type Props = {
  c: ImportCandidate;
  pick: RowPick;
  /** Every entity a piece of the plan already links. */
  linked: ReadonlySet<string>;
  states: Readonly<Record<string, HAState | undefined>>;
  kinds: readonly KindGroup[];
  editable: boolean;
  onChange: (next: RowPick) => void;
};

/**
 * One device the scan found: tick it, see what it looks like and why, change the kind, see the entities that will be linked (with what each measures) and tick more of the device's
 * other entities (12 in all), see the services that run on it. A device the plan already links is dimmed, says so and cannot be ticked, so a second run never adds it twice.
 */
export default function RackImportRow({
  c,
  pick,
  linked,
  states,
  kinds,
  editable,
  onChange,
}: Props) {
  const id = useId();
  if (c.alreadyLinked)
    return (
      <li className="rki-row is-linked">
        <div className="rki-main">
          <span className="rki-name">{c.name}</span>
          <span className="rki-state">Already in a rack</span>
        </div>
      </li>
    );
  const size = sizeOf(c, pick);
  const more = offerable(c, linked);
  const left = extrasLeft(c, pick);
  return (
    <li className="rki-row" data-on={pick.on || undefined}>
      <div className="rki-main">
        <label className="rki-check">
          <input
            type="checkbox"
            checked={pick.on}
            disabled={!editable}
            onChange={(e) => onChange({ ...pick, on: e.target.checked })}
          />
          <span className="rki-name">{c.name}</span>
        </label>
        <span className="rki-conf" data-level={c.confidence}>
          {CONFIDENCE[c.confidence]}
        </span>
      </div>
      <p className="rki-why">{c.why}</p>
      {c.elsewhere && (
        <p className="rki-why">
          {c.virtual
            ? 'A virtual machine, not a box: tick it only if you want a stand-in for it in the rack.'
            : 'Home Assistant knows it only as a Proxmox node, so it cannot tell where it sits. Tick it if it is in this rack.'}
        </p>
      )}
      {c.services?.length ? (
        <details className="rki-more rki-services">
          <summary>
            {c.services.length} {c.services.length === 1 ? 'service runs' : 'services run'} on it
          </summary>
          <ul>
            {c.services.map((s) => (
              <li key={s.label}>
                <span>{s.label}</span>
                <i>{SERVICE_KIND_WORD[s.kind]}</i>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      <div className="rki-size">
        <Numeral value={size.u} unit="U" size="sm" />
        <span>{WIDTH_WORD[size.width]}</span>
        <label className="rki-kind">
          <span className="eyebrow">Kind</span>
          <select
            value={kindOf(c, pick)}
            disabled={!editable}
            onChange={(e) =>
              onChange({ ...pick, kind: e.target.value === c.kind ? undefined : e.target.value })
            }
          >
            {kinds.map((g) => (
              <optgroup key={g.label} label={g.label}>
                {g.options.map((o) => (
                  <option key={o.kind} value={o.kind}>
                    {o.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
      </div>
      <ul className="rki-chips" aria-label={`Entities linked to ${c.name}`}>
        {chipsOf(c, pick, states).map((e) => (
          <li key={e.id} title={e.id}>
            <i>{e.primary ? `${e.role}, main` : e.role}</i>
            <span>{e.name}</span>
          </li>
        ))}
      </ul>
      {more.length > 0 && (
        <details className="rki-more">
          <summary>
            {more.length} more {more.length === 1 ? 'entity' : 'entities'} of this device
          </summary>
          <ul>
            {more.map((entity) => {
              const chip = chipOf(entity, false, states);
              const on = pick.extras.includes(entity);
              return (
                <li key={entity}>
                  <label className="rki-check" htmlFor={`${id}-${entity}`}>
                    <input
                      id={`${id}-${entity}`}
                      type="checkbox"
                      checked={on}
                      disabled={!editable || (!on && left === 0)}
                      onChange={(e) => onChange(toggleExtra(c, pick, entity, e.target.checked))}
                    />
                    <span>{chip.name}</span>
                    <i>{chip.role}</i>
                  </label>
                </li>
              );
            })}
          </ul>
          <p className="field-note">
            {left === 0
              ? 'A piece links at most 12 entities.'
              : `${left} more can be linked to this piece.`}
          </p>
        </details>
      )}
    </li>
  );
}
