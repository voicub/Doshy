'use client';
import { CrosshairIcon, PowerIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import Eyebrow from '@/core/components/ui/eyebrow';
import { domainOf } from '@/features/devices/domain/ha-state.model';
import EntityPicker from '@/features/devices/presentation/entity-picker';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';
import { useRackUi } from '@/features/racks/application/rack-ui.store';
import { rackPatch, useRackEditable } from '@/features/racks/application/use-rack-edit';
import { gearName } from '@/features/racks/domain/rack-names.utils';
import { cleanEntities, cleanGear } from '@/features/racks/domain/rack-sanitize.utils';
import {
  MAX_LABEL,
  MAX_NOTES,
  MAX_SERIAL,
  type GearNotes,
} from '@/features/racks/domain/rack.model';
import RackText from './rack-field';
import RackEntities, { GEAR_DOMAINS } from './rack-inspector-entities';
import RackServices from './rack-inspector-services';
import './rack-inspector.css';

/** One text of the notes block, changed on its own as one undo step. */
const setNote = (item: Item, key: keyof GearNotes, text: string) =>
  rackPatch(item.id, { gear: cleanGear({ ...item.gear, [key]: text }) });

/** The power switch of a device linked to a `switch` entity. It goes through the store's guarded action (never a raw service call) and off through a confirm step: it may be the NAS. */
function PowerSwitch({ item, editable }: { item: Item; editable: boolean }) {
  const entity = item.entity;
  const state = useStore((s) => (entity ? s.states[entity]?.state : undefined));
  const [ask, setAsk] = useState(false);
  if (!entity || domainOf(entity) !== 'switch' || (state !== 'on' && state !== 'off')) return null;
  const on = state === 'on';
  const run = () => {
    setAsk(false);
    void useStore.getState().toggle(entity);
  };
  return (
    <div className="field rk-power">
      <Eyebrow>Power</Eyebrow>
      {ask ? (
        <div className="rk-btns" role="group" aria-label={`Turn off ${gearName(item)}`}>
          <span className="hint">Turn off {gearName(item)}? Anything on it stops.</span>
          <button type="button" className="btn danger" onClick={run}>
            Turn off
          </button>
          <button type="button" className="btn" onClick={() => setAsk(false)}>
            Cancel
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="btn"
          disabled={!editable}
          onClick={() => (on ? setAsk(true) : run())}
        >
          <PowerIcon size={14} aria-hidden /> {on ? 'Turn off' : 'Turn on'}
        </button>
      )}
      <small className="field-note">
        The switch is {state}.{' '}
        {editable ? '' : 'Controls are off while a past moment is shown or on a read-only page.'}
      </small>
    </div>
  );
}

/**
 * The inspector section of one mounted piece of equipment: the label the front plate shows, its primary Home Assistant entity and up to 12 more (each with its live reading and role), notes, serial
 * and asset tag, its power switch and Locate. Text fields save when left or on Enter; every save is one undo step and goes through `cleanGear` and `cleanEntities`.
 */
export default function RackInspectorGear({ item }: { item: Item }) {
  const editable = useRackEditable();
  const g = item.gear;
  return (
    <div className="rk-insp">
      <RackText
        label="Label on the front"
        value={g?.label ?? ''}
        max={MAX_LABEL}
        disabled={!editable}
        placeholder={gearName({ kind: item.kind })}
        onCommit={(t) => setNote(item, 'label', t)}
      />
      {editable ? (
        <EntityPicker
          label="Home Assistant entity"
          value={item.entity}
          onChange={(entity) =>
            rackPatch(item.id, { entity, entities: cleanEntities(item.entities, entity) })
          }
          domains={GEAR_DOMAINS}
          fit={GEAR_DOMAINS}
        />
      ) : (
        <p className="hint">Entity: {item.entity ?? 'none linked'}</p>
      )}
      <RackEntities item={item} editable={editable} />
      <RackServices item={item} />
      <PowerSwitch item={item} editable={editable} />
      <RackText
        label="Notes"
        value={g?.notes ?? ''}
        max={MAX_NOTES}
        multiline
        disabled={!editable}
        onCommit={(t) => setNote(item, 'notes', t)}
      />
      <div className="rk-pair">
        <RackText
          label="Serial"
          value={g?.serial ?? ''}
          max={MAX_SERIAL}
          disabled={!editable}
          onCommit={(t) => setNote(item, 'serial', t)}
        />
        <RackText
          label="Asset tag"
          value={g?.asset ?? ''}
          max={MAX_SERIAL}
          disabled={!editable}
          onCommit={(t) => setNote(item, 'asset', t)}
        />
      </div>
      <button
        type="button"
        className="btn"
        onClick={() => useRackUi.getState().locateItem(item.id)}
      >
        <CrosshairIcon size={14} aria-hidden /> Locate in 3D
      </button>
    </div>
  );
}
