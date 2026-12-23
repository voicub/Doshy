'use client';
import { MagnifyingGlassIcon } from '@phosphor-icons/react';
import { useId, useMemo, useState, type KeyboardEvent } from 'react';
import { useStore } from '@/features/plans/application/plans.store';
import { openRackView } from '@/features/racks/application/rack-commands.utils';
import { useRackUi } from '@/features/racks/application/rack-ui.store';
import { gearDefOf } from '@/features/racks/domain/rack-geometry.utils';
import { searchRacks, type RackHit } from '@/features/racks/domain/rack-search.utils';
import { ROLE_ICON } from './rack-role-icon.utils';

/** Open the rack a hit is in and put the piece forward: select it, blink its LED in 3D and turn to the face it is on. */
export function openHit(hit: RackHit): void {
  const ui = useRackUi.getState();
  const s = useStore.getState();
  if (ui.open !== hit.rackId) openRackView(hit.rackId);
  if (hit.isRack) return;
  const item = s.plan.items.find((i) => i.id === hit.id);
  const face = item?.mount?.face === 'rear' ? 'rear' : 'front';
  if (useRackUi.getState().face !== face && gearDefOf(item?.kind ?? '')?.gear.u !== 0)
    useRackUi.getState().setFace(face);
  useRackUi.getState().locateItem(hit.id);
}

/** Search across every rack: name, label, kind, linked entity, serial and asset tag. A result opens its rack and selects the device. */
export default function RackSearch() {
  const id = useId();
  const items = useStore((s) => s.plan.items);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const hits = useMemo(
    () =>
      searchRacks(
        { items },
        query,
        (entity) => useStore.getState().states[entity]?.attributes.friendly_name,
      ),
    [items, query],
  );
  const open = query.trim().length > 0;
  const pick = (hit: RackHit | undefined) => {
    if (!hit) return;
    openHit(hit);
    setQuery('');
    setActive(0);
  };
  const keys = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) =>
        Math.min(hits.length - 1, Math.max(0, a + (e.key === 'ArrowDown' ? 1 : -1))),
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      pick(hits[active]);
    } else if (e.key === 'Escape' && open) {
      e.stopPropagation();
      setQuery('');
    }
  };
  return (
    <div className="rk-search">
      <label className="search rk-search-box">
        <MagnifyingGlassIcon size={14} aria-hidden />
        <input
          type="search"
          role="combobox"
          aria-label="Search every rack"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-activedescendant={open && hits[active] ? `${id}-${active}` : undefined}
          placeholder="Search racks, devices, serials, entities"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={keys}
        />
      </label>
      {open && (
        <ul id={`${id}-list`} className="rk-search-list" role="listbox" aria-label="Search results">
          {hits.map((h, k) => {
            const kind = items.find((i) => i.id === h.id)?.kind ?? '';
            const Icon = ROLE_ICON[gearDefOf(kind)?.gear.role ?? 'unknown'];
            return (
              <li
                key={h.id}
                id={`${id}-${k}`}
                role="option"
                aria-selected={k === active}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(h);
                }}
                onMouseMove={() => setActive(k)}
              >
                <Icon size={14} aria-hidden />
                <span>{h.name}</span>
                <small>{h.detail}</small>
              </li>
            );
          })}
          {!hits.length && (
            <li className="rk-search-none" role="presentation">
              Nothing matches. Names, kinds, serial and asset tags and entity ids are searched.
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
