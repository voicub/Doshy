'use client';
import { PlusIcon, XIcon } from '@phosphor-icons/react';
import { useEffect, useMemo, useState } from 'react';
import { domainLabel, stateText } from '@/features/devices/domain/entity-suggest.utils';
import { useAreas } from '@/features/devices/application/ha-areas.store';
import { useStore } from '@/features/plans/application/plans.store';
import MonoLabel from '@/core/components/ui/mono-label';

const MAX_LISTED = 30;

/**
 * Several Home Assistant entities for one card: the chosen ones as removable chips, then a search over the entities of the kinds this card can show.
 * (EntityPicker links one entity to one thing; a card needs a list, so this is its own small control.)
 */
export default function MobileEntityMulti({
  label,
  value,
  domains,
  max,
  onChange,
}: {
  label: string;
  value: string[];
  domains: readonly string[];
  max: number;
  onChange: (next: string[]) => void;
}) {
  const states = useStore((s) => s.states);
  const { areas, entityArea, load } = useAreas();
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState(''); // a card that takes any entity (the table) can narrow the list to one kind
  useEffect(() => void load(), [load]);

  const areaName = useMemo(() => Object.fromEntries(areas.map((a) => [a.id, a.name])), [areas]);
  const chosen = useMemo(() => new Set(value), [value]);
  const options = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out: { id: string; name: string; area: string }[] = [];
    for (const [id, st] of Object.entries(states)) {
      const dom = id.split('.')[0];
      if (
        chosen.has(id) ||
        (domains.length > 0 && !domains.includes(dom)) ||
        (kind && dom !== kind)
      )
        continue;
      const name = st.attributes.friendly_name ?? id;
      const a = entityArea[id];
      const area = a ? (areaName[a] ?? a) : '';
      if (q && !`${id} ${name} ${area}`.toLowerCase().includes(q)) continue;
      out.push({ id, name, area });
    }
    out.sort((a, b) => a.name.localeCompare(b.name));
    return out;
  }, [states, domains, chosen, query, kind, entityArea, areaName]);

  const kinds = useMemo(
    () =>
      domains.length > 0
        ? []
        : [...new Set(Object.keys(states).map((id) => id.split('.')[0]))].sort(),
    [states, domains],
  );
  const full = value.length >= max;
  const shown = options.slice(0, MAX_LISTED);
  return (
    <div className="mc-multi">
      <MonoLabel>{`${label} (${value.length} of ${max})`}</MonoLabel>
      {value.length > 0 && (
        <ul className="mc-chips" aria-label={`Chosen: ${label}`}>
          {value.map((id) => {
            const st = states[id];
            const name = st?.attributes.friendly_name ?? id;
            return (
              <li key={id} className="mc-chip" data-missing={!st}>
                <span className="mc-card-text">
                  <b>{name}</b>
                  <small>{st ? stateText(st) : 'not found in Home Assistant'}</small>
                </span>
                <button
                  type="button"
                  className="mc-chip-x"
                  aria-label={`Remove ${name}`}
                  onClick={() => onChange(value.filter((v) => v !== id))}
                >
                  <XIcon size={14} aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {full ? (
        <p className="hint">{`A card holds up to ${max}. Remove one to add another.`}</p>
      ) : (
        <>
          {kinds.length > 0 && (
            <div className="field">
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value)}
                aria-label="Kind of device"
              >
                <option value="">All kinds of device</option>
                {kinds.map((k) => (
                  <option key={k} value={k}>
                    {domainLabel(k)}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="field">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name, room or id"
              aria-label={`Search ${label.toLowerCase()}`}
              autoComplete="off"
            />
          </div>
          {Object.keys(states).length === 0 ? (
            <p className="hint" role="status">
              Home Assistant has not sent its devices yet, so there is nothing to pick from.
            </p>
          ) : shown.length === 0 ? (
            <p className="hint" role="status">
              {query ? 'Nothing matches that.' : 'No more devices of this kind.'}
            </p>
          ) : (
            <ul className="mc-opts" aria-label={`Add to ${label.toLowerCase()}`}>
              {shown.map((o) => (
                <li key={o.id}>
                  <button
                    type="button"
                    className="mc-opt"
                    onClick={() => onChange([...value, o.id])}
                  >
                    <PlusIcon size={14} aria-hidden />
                    <span className="mc-card-text">
                      <b>{o.name}</b>
                      <small>{o.area ? `${o.area} / ${o.id}` : o.id}</small>
                    </span>
                  </button>
                </li>
              ))}
              {options.length > shown.length && (
                <li className="hint">{`${options.length - shown.length} more: type to narrow the list.`}</li>
              )}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
