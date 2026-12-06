'use client';
import { useMemo, useState } from 'react';
import { changedText, whereWord, type MapPerson } from '@/features/map/domain/map-people.utils';
import {
  NAME_MAX,
  parsePersonInput,
  type PersonRow,
  type TrackerRow,
} from '@/features/map/domain/map-zones.utils';
import { MapConfirm, MapNotice } from './map-fields';
import MonoLabel from '@/core/components/ui/mono-label';
import { useMapUi } from '@/features/map/application/map.store';

const MANY = 8; // from this many trackers on, a search box helps

/** Who this is on the map: state, when it changed, where, which trackers feed them; a button to edit when Home Assistant lets us. */
export function PersonDetail({
  person,
  row,
  now,
}: {
  person: MapPerson;
  row: PersonRow | undefined;
  now: number;
}) {
  const trackers = useMapUi((s) => s.trackers);
  const editError = useMapUi((s) => s.editError);
  const [editing, setEditing] = useState(false);
  if (editing && row)
    return <PersonForm row={row} trackers={trackers} onDone={() => setEditing(false)} />;
  const names = new Map(trackers.map((t) => [t.entityId, t.name]));
  const changed = changedText(person, now);
  return (
    <div className="map-form">
      <dl className="map-facts">
        <dt>Now</dt>
        <dd>
          {whereWord(person.state)}
          {changed && <> · {changed}</>}
        </dd>
        <dt>Position</dt>
        <dd>
          {person.at
            ? `${person.at.latitude.toFixed(5)}, ${person.at.longitude.toFixed(5)}${person.accuracy ? ` (can be off by ${Math.round(person.accuracy)} m)` : ''}`
            : 'Not known. None of their device trackers gives a position.'}
        </dd>
        {person.source && (
          <>
            <dt>Position from</dt>
            <dd>{names.get(person.source) ?? person.source}</dd>
          </>
        )}
        <dt>Device trackers</dt>
        <dd>
          {row?.deviceTrackers.length
            ? row.deviceTrackers.map((t) => names.get(t) ?? t).join(', ')
            : 'None chosen'}
        </dd>
      </dl>
      <p className="hint">
        Home Assistant works out where a person is from their device trackers, so the position
        itself cannot be changed here. To change it, choose which trackers belong to this person.
      </p>
      <MapNotice />
      {row?.editable ? (
        <div className="map-actions">
          <button type="button" className="btn primary" onClick={() => setEditing(true)}>
            Edit person
          </button>
        </div>
      ) : (
        <p className="map-notice info" role="note">
          {editError ??
            "This person is set in Home Assistant's configuration file, so it cannot be changed here. Change it there."}
        </p>
      )}
    </div>
  );
}

/** A new person (`row` undefined) or an existing one: name and which device trackers belong to them. */
export function PersonForm({
  row,
  trackers,
  onDone,
}: {
  row?: PersonRow;
  trackers: readonly TrackerRow[];
  onDone: () => void;
}) {
  const busy = useMapUi((s) => s.busy);
  const { addPerson, removePerson, savePerson } = useMapUi((s) => s.actions);
  const [name, setName] = useState(row?.name ?? '');
  const [chosen, setChosen] = useState<string[]>(row?.deviceTrackers ?? []);
  const [q, setQ] = useState('');
  const [confirming, setConfirming] = useState(false);
  const known = useMemo(() => new Set(trackers.map((t) => t.entityId)), [trackers]);
  const [first] = useState(() => new Set(chosen)); // the person's own trackers on top, in the order they had when the form opened (ticking one must not make the list jump)
  const shown = useMemo(() => {
    const w = q.trim().toLowerCase();
    // a tracker this person already has stays listed even when Home Assistant no longer reports it, so saving never drops it unseen
    const all = [
      ...trackers,
      ...[...first].filter((c) => !known.has(c)).map((entityId) => ({ entityId, name: entityId })),
    ].sort((a, b) => Number(first.has(b.entityId)) - Number(first.has(a.entityId)));
    return w ? all.filter((t) => `${t.name} ${t.entityId}`.toLowerCase().includes(w)) : all;
  }, [trackers, first, known, q]);
  const allowed = new Set([...known, ...(row?.deviceTrackers ?? [])]);
  const valid = row
    ? parsePersonInput({ personId: row.personId, name, deviceTrackers: chosen }, 'update', allowed)
    : parsePersonInput({ name, deviceTrackers: chosen }, 'create', allowed);
  const problem = !valid.ok && name.trim() ? valid.error : '';
  const changed =
    !row ||
    name.trim() !== row.name ||
    chosen.length !== row.deviceTrackers.length ||
    chosen.some((c) => !row.deviceTrackers.includes(c));
  const toggle = (id: string) =>
    setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));

  const save = async () => {
    if (!valid.ok) return;
    const ok = row
      ? await savePerson(row, {
          ...(name.trim() !== row.name ? { name: name.trim() } : {}),
          deviceTrackers: chosen,
        })
      : await addPerson(name.trim(), chosen);
    if (ok) onDone();
  };

  return (
    <div className="map-form">
      <div className="field">
        <label htmlFor="map-person-name">
          <MonoLabel>Name</MonoLabel>
        </label>
        <input
          id="map-person-name"
          value={name}
          maxLength={NAME_MAX}
          autoComplete="off"
          placeholder="Anna"
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <fieldset className="map-trackers">
        <legend>
          <MonoLabel>Device trackers of this person</MonoLabel>
        </legend>
        <p className="hint">
          Home Assistant follows these (usually a phone) to know where they are.
        </p>
        {trackers.length >= MANY && (
          <input
            type="search"
            className="map-search"
            aria-label="Search device trackers"
            placeholder="Search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        )}
        <ul>
          {shown.map((t) => (
            <li key={t.entityId}>
              <label>
                <input
                  type="checkbox"
                  checked={chosen.includes(t.entityId)}
                  onChange={() => toggle(t.entityId)}
                />{' '}
                <span>
                  {t.name}
                  <small>{t.entityId}</small>
                </span>
              </label>
            </li>
          ))}
          {!shown.length && (
            <li className="hint">
              {trackers.length
                ? 'No tracker matches.'
                : 'Home Assistant has no device trackers yet.'}
            </li>
          )}
        </ul>
      </fieldset>
      {problem && (
        <p className="map-notice bad" role="alert">
          {problem}
        </p>
      )}
      <MapNotice />
      <div className="map-actions">
        <button
          type="button"
          className="btn primary"
          disabled={busy || !valid.ok || !changed}
          onClick={() => void save()}
        >
          {row ? 'Save' : 'Add person'}
        </button>
        <button type="button" className="btn" disabled={busy} onClick={onDone}>
          {row ? 'Cancel' : 'Close'}
        </button>
        {row && (
          <button
            type="button"
            className="btn danger"
            disabled={busy}
            onClick={() => setConfirming(true)}
          >
            Remove...
          </button>
        )}
      </div>
      {row && confirming && (
        <MapConfirm
          question={`Remove person ${row.name}? Their device trackers stay, but automations that use this person stop working.`}
          yes="Remove person"
          busy={busy}
          onYes={() => void removePerson(row)}
          onNo={() => setConfirming(false)}
        />
      )}
    </div>
  );
}
