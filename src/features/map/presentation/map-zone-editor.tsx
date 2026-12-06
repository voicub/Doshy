'use client';
import { useState } from 'react';
import {
  fieldsOf,
  radiusToSlider,
  readOnlyReason,
  sliderToRadius,
} from '@/features/map/domain/map-zone-edit.utils';
import {
  parseZoneInput,
  NAME_MAX,
  type ZoneFields,
  type ZoneRow,
} from '@/features/map/domain/map-zones.utils';
import { formatDistance } from '@/features/map/domain/map-view.utils';
import { MapCheck, MapConfirm, MapNotice, MapNumber } from './map-fields';
import MonoLabel from '@/core/components/ui/mono-label';
import { isDirty, useMapUi } from '@/features/map/application/map.store';

/** One zone: a form for one that can be edited (the map shows each change at once; Save sends it), plain facts and where to change it for one that cannot. `row` is null for a new zone. */
export default function MapZoneEditor({ row }: { row: ZoneRow | null }) {
  const work = useMapUi((s) => s.work);
  const zones = useMapUi((s) => s.zones);
  const busy = useMapUi((s) => s.busy);
  const editError = useMapUi((s) => s.editError);
  const { cancelZone, patchZone, removeZone, saveZone } = useMapUi((s) => s.actions);
  const [confirming, setConfirming] = useState(false);

  if (row && !row.editable)
    return <ReadOnlyZone row={row} reason={readOnlyReason(row, editError)} />;
  const f = work?.fields ?? (row ? fieldsOf(row) : null);
  if (!f) return null;
  const change = (c: Partial<ZoneFields>) => patchZone(c, row ?? undefined);
  const parsed = parseZoneInput(f, 'create');
  const dirty = isDirty(work, zones);
  const problem = !parsed.ok && f.name.trim() ? parsed.error : '';
  const iconKept = !!row?.icon && f.icon === '';

  return (
    <div className="map-form">
      {!row && (
        <p className="hint">
          Drag the dot on the map to move the zone and the round handle to resize it. Name it, then
          press Add zone.
        </p>
      )}
      {row && (
        <p className="hint">
          Drag the dot on the map to move this zone and the round handle to resize it. Nothing
          changes in Home Assistant until you press Save.
        </p>
      )}
      <div className="field">
        <label htmlFor="map-zone-name">
          <MonoLabel>Name</MonoLabel>
        </label>
        <input
          id="map-zone-name"
          value={f.name}
          maxLength={NAME_MAX}
          placeholder="Work, School, Gym"
          autoComplete="off"
          onChange={(e) => change({ name: e.target.value })}
        />
      </div>
      <div className="field">
        <label htmlFor="map-zone-radius">
          <MonoLabel>Size: {formatDistance(f.radius)} from the centre</MonoLabel>
        </label>
        <input
          id="map-zone-radius"
          type="range"
          min={0}
          max={100}
          step={1}
          value={radiusToSlider(f.radius)}
          aria-valuetext={formatDistance(f.radius)}
          onChange={(e) => change({ radius: sliderToRadius(Number(e.target.value)) })}
        />
        <MapNumber
          label="Radius in metres"
          unit="m"
          value={f.radius}
          onChange={(radius) => change({ radius })}
        />
      </div>
      <details className="map-adv">
        <summary>Exact position</summary>
        <div className="map-pair">
          <MapNumber
            label="Latitude"
            value={f.latitude}
            onChange={(latitude) => change({ latitude })}
          />
          <MapNumber
            label="Longitude"
            value={f.longitude}
            onChange={(longitude) => change({ longitude })}
          />
        </div>
      </details>
      <MapCheck
        checked={f.passive}
        onChange={(passive) => change({ passive })}
        hint="A passive zone does not say where people are. Automations can still use it."
      >
        Passive zone
      </MapCheck>
      <div className="field">
        <label htmlFor="map-zone-icon">
          <MonoLabel>Icon (optional)</MonoLabel>
        </label>
        <input
          id="map-zone-icon"
          value={f.icon}
          placeholder="mdi:briefcase"
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => change({ icon: e.target.value.trim() })}
        />
        {iconKept && (
          <span className="field-note">
            Home Assistant keeps an icon once it is set: you can change it but not remove it.
          </span>
        )}
      </div>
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
          disabled={busy || !parsed.ok || !dirty}
          onClick={() => void saveZone()}
        >
          {row ? 'Save' : 'Add zone'}
        </button>
        <button
          type="button"
          className="btn"
          disabled={busy || (!dirty && !!row)}
          onClick={cancelZone}
        >
          {row ? 'Undo changes' : 'Cancel'}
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
          question={`Remove zone ${row.name}? Automations that use it stop working.`}
          yes="Remove zone"
          busy={busy}
          onYes={() => void removeZone(row)}
          onNo={() => setConfirming(false)}
        />
      )}
    </div>
  );
}

/** A zone from Home Assistant's own settings: where it is and how big, and where to change it. */
function ReadOnlyZone({ row, reason }: { row: ZoneRow; reason: string }) {
  return (
    <div className="map-form">
      <dl className="map-facts">
        <dt>Size</dt>
        <dd>{formatDistance(row.radius)} from the centre</dd>
        <dt>Position</dt>
        <dd>
          {row.latitude.toFixed(5)}, {row.longitude.toFixed(5)}
        </dd>
        {row.passive && (
          <>
            <dt>Passive</dt>
            <dd>It does not say where people are.</dd>
          </>
        )}
        {row.icon && (
          <>
            <dt>Icon</dt>
            <dd>{row.icon}</dd>
          </>
        )}
      </dl>
      <p className="map-notice info" role="note">
        {reason}
      </p>
    </div>
  );
}
