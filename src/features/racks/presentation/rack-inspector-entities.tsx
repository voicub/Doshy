'use client';
import { XIcon } from '@phosphor-icons/react';
import Eyebrow from '@/core/components/ui/eyebrow';
import { stateText } from '@/features/devices/domain/entity-suggest.utils';
import EntityPicker from '@/features/devices/presentation/entity-picker';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';
import { rackPatch } from '@/features/racks/application/use-rack-edit';
import { entityRole, type EntityRole } from '@/features/racks/domain/rack-readout.utils';
import { cleanEntities } from '@/features/racks/domain/rack-sanitize.utils';
import { MAX_GEAR_ENTITIES } from '@/features/racks/domain/rack.model';

/** What a sensor measures, as the word on its role chip. */
const ROLE_WORD: Record<EntityRole, string> = {
  power: 'Power',
  temperature: 'Temperature',
  cpu: 'CPU',
  memory: 'Memory',
  disk: 'Disk',
  uptime: 'Uptime',
  port: 'Ports',
  poe: 'PoE',
  fan: 'Fan',
  battery: 'Battery',
  runtime: 'Runtime',
  load: 'Load',
  traffic: 'Traffic',
  state: 'State',
  other: 'Other',
};

/** What a piece of rack equipment may be linked to: its power switch, its sensors, its update, its tracker. */
export const GEAR_DOMAINS = [
  'switch',
  'binary_sensor',
  'sensor',
  'update',
  'device_tracker',
  'input_boolean',
  'light',
  'fan',
  'climate',
  'number',
  'button',
];

function EntityRow({
  id,
  editable,
  onRemove,
}: {
  id: string;
  editable: boolean;
  onRemove: (id: string) => void;
}) {
  const st = useStore((s) => s.states[id]);
  const role = st ? ROLE_WORD[entityRole(id, st)] : 'Not found';
  return (
    <li className="rk-ent">
      <span className="rk-ent-role">{role}</span>
      <span className="rk-ent-main">
        <b>{st?.attributes.friendly_name ?? id}</b>
        <small>{id}</small>
      </span>
      <span className="rk-ent-val">{st ? stateText(st) : 'unavailable'}</span>
      {editable && (
        <button
          type="button"
          className="icon-btn"
          aria-label={`Unlink ${id}`}
          data-tip="Unlink"
          onClick={() => onRemove(id)}
        >
          <XIcon size={14} aria-hidden />
        </button>
      )}
    </li>
  );
}

/** The extra entities of a device beside its primary one (at most 12): each row says what it measures and its live reading; add or unlink one at a time, each one undo step. */
export default function RackEntities({ item, editable }: { item: Item; editable: boolean }) {
  const list = item.entities ?? [];
  const set = (next: string[]) =>
    rackPatch(item.id, { entities: cleanEntities(next, item.entity) });
  return (
    <div className="field rk-ents" role="group" aria-label="More entities">
      <Eyebrow>More entities</Eyebrow>
      {list.length > 0 && (
        <ul className="rk-ent-list">
          {list.map((id) => (
            <EntityRow
              key={id}
              id={id}
              editable={editable}
              onRemove={(x) => set(list.filter((e) => e !== x))}
            />
          ))}
        </ul>
      )}
      {editable && list.length < MAX_GEAR_ENTITIES && (
        <EntityPicker
          label="Add an entity"
          value={undefined}
          onChange={(id) => id && !list.includes(id) && set([...list, id])}
          domains={GEAR_DOMAINS}
          fit={GEAR_DOMAINS}
        />
      )}
      {list.length >= MAX_GEAR_ENTITIES && (
        <small className="field-note">
          That is the most a device can link ({MAX_GEAR_ENTITIES}).
        </small>
      )}
      {!list.length && (
        <small className="field-note">
          Temperature, power, CPU, ports: link what the device reports and the panel shows it.
        </small>
      )}
    </div>
  );
}
