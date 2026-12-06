'use client';
import {
  CaretDownIcon,
  CaretLeftIcon,
  CaretUpIcon,
  MapPinIcon,
  PlusIcon,
} from '@phosphor-icons/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { whereWord, type MapPerson } from '@/features/map/domain/map-people.utils';
import { formatDistance } from '@/features/map/domain/map-view.utils';
import type { PersonRow, ZoneRow } from '@/features/map/domain/map-zones.utils';
import { colorOf, letterOf, prefsOf } from '@/features/presence/domain/presence-settings.model';
import { usePresence } from '@/features/presence/application/presence.store';
import { useNow } from '@/core/hooks/use-now';
import { usePeople } from './map-persons';
import { PersonDetail, PersonForm } from './map-person-editor';
import MapZoneEditor from './map-zone-editor';
import ErrorState from '@/core/components/ui/error-state';
import PanelState from '@/core/components/ui/panel-state';
import MonoLabel from '@/core/components/ui/mono-label';
import { MapNotice } from './map-fields';
import { useMapUi } from '@/features/map/application/map.store';

const MINUTE_MS = 60_000;

function PersonRowButton({ p }: { p: MapPerson }) {
  const { select } = useMapUi((s) => s.actions);
  const prefs = usePresence((s) => s.people);
  const pf = prefsOf({ people: prefs }, p.entityId);
  const at = p.at;
  return (
    <li>
      <button
        type="button"
        className="map-row"
        onClick={() =>
          select(
            { kind: 'person', id: p.entityId },
            at
              ? { latitude: at.latitude, longitude: at.longitude, radius: p.accuracy ?? 150 }
              : undefined,
          )
        }
      >
        <span
          className="map-person-dot sm"
          style={{ ['--person' as string]: colorOf(p.entityId, pf) }}
          aria-hidden
        >
          {letterOf(p.name, pf)}
        </span>
        <span className="map-row-text">
          {p.name}
          <small>
            {whereWord(p.state)}
            {at ? '' : ' · no position'}
          </small>
        </span>
      </button>
    </li>
  );
}

function ZoneRowButton({ z }: { z: ZoneRow }) {
  const { select } = useMapUi((s) => s.actions);
  return (
    <li>
      <button
        type="button"
        className="map-row"
        onClick={() =>
          select(
            { kind: 'zone', id: z.entityId },
            { latitude: z.latitude, longitude: z.longitude, radius: z.radius },
          )
        }
      >
        <MapPinIcon size={18} aria-hidden />
        <span className="map-row-text">
          {z.name}
          <small>
            {formatDistance(z.radius)}
            {z.entityId === 'zone.home' ? ' · Home' : z.editable ? '' : ' · set in Home Assistant'}
          </small>
        </span>
      </button>
    </li>
  );
}

/** The lists: zones and people, each with its add button. */
function Lists({ people, onNewPerson }: { people: MapPerson[]; onNewPerson: () => void }) {
  const zones = useMapUi((s) => s.zones);
  const editError = useMapUi((s) => s.editError);
  const loading = useMapUi((s) => s.loading);
  const loadError = useMapUi((s) => s.loadError);
  const { load, startAddZone } = useMapUi((s) => s.actions);
  const sorted = useMemo(
    () =>
      [...zones].sort(
        (a, b) =>
          Number(b.entityId === 'zone.home') - Number(a.entityId === 'zone.home') ||
          a.name.localeCompare(b.name),
      ),
    [zones],
  );
  const noPos = people.filter((p) => !p.at);
  if (loadError)
    return (
      <ErrorState
        title="Could not load zones and people"
        text={loadError}
        still="You can still look around the map."
        onRetry={() => void load()}
      />
    );
  return (
    <div className="map-lists">
      {editError && (
        <p className="map-notice info" role="note">
          {editError}
        </p>
      )}
      <MapNotice />
      <section aria-label="Zones">
        <header className="map-sec">
          <MonoLabel>Zones · {zones.length}</MonoLabel>
          <button type="button" className="btn" onClick={startAddZone}>
            <PlusIcon size={14} /> Add a zone
          </button>
        </header>
        <PanelState
          loading={loading && !zones.length}
          label="Loading zones"
          lines={3}
          empty={!zones.length}
          emptyTitle="No zones yet"
          emptyText="Home Assistant has no zones. Add one to see it on the map."
        >
          <ul>
            {sorted.map((z) => (
              <ZoneRowButton key={z.entityId} z={z} />
            ))}
          </ul>
        </PanelState>
      </section>
      <section aria-label="People">
        <header className="map-sec">
          <MonoLabel>People · {people.length}</MonoLabel>
          <button type="button" className="btn" onClick={onNewPerson}>
            <PlusIcon size={14} /> Add a person
          </button>
        </header>
        <ul>
          {people
            .filter((p) => p.at)
            .map((p) => (
              <PersonRowButton key={p.entityId} p={p} />
            ))}
        </ul>
        {noPos.length > 0 && (
          <>
            <p className="hint">No position from Home Assistant, so not on the map:</p>
            <ul>
              {noPos.map((p) => (
                <PersonRowButton key={p.entityId} p={p} />
              ))}
            </ul>
          </>
        )}
        {!people.length && <p className="hint">Home Assistant has no people yet.</p>}
      </section>
    </div>
  );
}

/** The panel at the side of the map (a bottom sheet on small screens): the lists, and the zone or person you picked. */
export default function MapSide() {
  const sel = useMapUi((s) => s.sel);
  const zones = useMapUi((s) => s.zones);
  const persons = useMapUi((s) => s.persons);
  const trackers = useMapUi((s) => s.trackers);
  const work = useMapUi((s) => s.work);
  const adding = useMapUi((s) => s.adding);
  const { select } = useMapUi((s) => s.actions);
  const now = useNow(MINUTE_MS);
  const people = usePeople();
  const [newPerson, setNewPerson] = useState(false);
  const [userOpen, setUserOpen] = useState<boolean | null>(null); // small screens: the bottom sheet is a bar until something is picked, so the map is what you see
  const person = sel?.kind === 'person' ? people.find((p) => p.entityId === sel.id) : undefined;
  const personRow: PersonRow | undefined = person
    ? persons.find((r) => r.entityId === person.entityId)
    : undefined;
  const zone =
    sel?.kind === 'zone' && sel.id !== 'new' ? zones.find((z) => z.entityId === sel.id) : undefined;
  const detail = !!zone || !!person || !!work || newPerson;
  const title = newPerson
    ? 'New person'
    : work?.entityId === null
      ? 'New zone'
      : (zone?.name ?? person?.name ?? 'Zones and people');
  const open = userOpen ?? detail; // placing a zone closes the sheet, so the map is all there is to tap
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    body.current?.scrollTo(0, 0);
  }, [title]); // a new page of the panel starts at its top
  useEffect(() => {
    setUserOpen(null);
  }, [detail, adding]);

  return (
    <aside className="map-side hud" aria-label="Zones and people" data-open={open ? '1' : '0'}>
      <header className="map-side-head">
        {detail && (
          <button
            type="button"
            className="icon-btn map-back"
            aria-label="Back to the list"
            onClick={() => (newPerson ? setNewPerson(false) : select(null))}
          >
            <CaretLeftIcon size={16} />
          </button>
        )}
        <h2 className="map-side-title">{title}</h2>
        <button
          type="button"
          className="icon-btn map-fold"
          aria-expanded={open}
          aria-label={open ? 'Hide the panel' : 'Show the panel'}
          onClick={() => setUserOpen(!open)}
        >
          {open ? <CaretDownIcon size={16} /> : <CaretUpIcon size={16} />}
        </button>
      </header>
      <div className="map-side-body" ref={body}>
        {newPerson ? (
          <PersonForm trackers={trackers} onDone={() => setNewPerson(false)} />
        ) : work || zone ? (
          <MapZoneEditor row={zone ?? null} />
        ) : person ? (
          <PersonDetail key={person.entityId} person={person} row={personRow} now={now} />
        ) : (
          <Lists
            people={people}
            onNewPerson={() => {
              select(null);
              setNewPerson(true);
            }}
          />
        )}
      </div>
    </aside>
  );
}
