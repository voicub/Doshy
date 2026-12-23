'use client';
import { CopyIcon, TrashIcon } from '@phosphor-icons/react';
import Eyebrow from '@/core/components/ui/eyebrow';
import NumField from '@/core/components/ui/num-field';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';
import { openRackView } from '@/features/racks/application/rack-commands.utils';
import { rackEdit, rackPatch, useRackEditable } from '@/features/racks/application/use-rack-edit';
import { rackDefOf } from '@/features/racks/domain/rack-geometry.utils';
import { duplicateRack } from '@/features/racks/domain/rack-ops.utils';
import { kindLabel } from '@/features/racks/domain/rack-names.utils';
import { cleanGear, cleanRackMeta } from '@/features/racks/domain/rack-sanitize.utils';
import { MAX_LABEL } from '@/features/racks/domain/rack.model';
import RackText from './rack-field';
import RackDoorLink from './rack-door-link';
import RackLightLink from './rack-light-link';
import RackInspectorGear from './rack-inspector-gear';
import './rack-inspector.css';

/** Copy a rack with its equipment (no entity link, door contact or serial travels: a copy must not drive the same device twice) and open the copy. */
function copyRack(rackId: string): void {
  const made: { id?: string } = {};
  rackEdit((plan) => {
    const done = duplicateRack(plan, rackId);
    made.id = done?.id;
    return done?.plan ?? null;
  });
  if (made.id) openRackView(made.id);
}

/**
 * The inspector section of a rack: its name, the contacts of its doors, how long a door may stay open before Twin health says so, Open rack, Duplicate rack and Delete rack. A rack that holds
 * equipment asks what to do with it first (the dialog `rack-delete-dialog.tsx`).
 */
function RackMetaSection({ item }: { item: Item }) {
  const editable = useRackEditable();
  const doors = rackDefOf(item.kind)?.rack.doors;
  const meta = item.rack;
  const held = useStore((s) => s.plan.items.filter((i) => i.mount?.rack === item.id).length);
  return (
    <div className="rk-insp">
      <RackText
        label="Name"
        value={item.gear?.label ?? ''}
        max={MAX_LABEL}
        disabled={!editable}
        placeholder={kindLabel(item.kind)}
        onCommit={(t) => rackPatch(item.id, { gear: cleanGear({ ...item.gear, label: t }) })}
      />
      {doors?.front && (
        <RackDoorLink rack={item} side="front" editable={editable} other={meta?.rearDoor} />
      )}
      {doors?.rear && (
        <RackDoorLink rack={item} side="rear" editable={editable} other={meta?.door} />
      )}
      {(doors?.front || doors?.rear) && (
        <div className="field">
          <NumField
            label="Alert after"
            unit="min open"
            value={meta?.alertMin ?? 0}
            min={0}
            max={1440}
            step={5}
            live={false}
            readOnly={!editable}
            onChange={(v) =>
              rackPatch(item.id, {
                rack: cleanRackMeta({ ...meta, alertMin: v > 0 ? v : undefined }),
              })
            }
          />
          <small className="field-note">
            Twin health says so when a door stays open this long. 0 turns it off.
          </small>
        </div>
      )}
      <RackLightLink rack={item} editable={editable} />
      <Eyebrow>{held === 1 ? '1 piece mounted' : `${held} pieces mounted`}</Eyebrow>
      <div className="rk-btns">
        <button type="button" className="btn primary" onClick={() => openRackView(item.id)}>
          Open rack
        </button>
        <button
          type="button"
          className="btn"
          disabled={!editable}
          onClick={() => copyRack(item.id)}
        >
          <CopyIcon size={14} aria-hidden /> Duplicate rack
        </button>
        <button
          type="button"
          className="btn danger"
          disabled={!editable}
          onClick={() => useStore.getState().remove('item', item.id)}
        >
          <TrashIcon size={14} aria-hidden /> Delete rack
        </button>
      </div>
    </div>
  );
}

/**
 * The rack section of the furniture inspector (one small additive line there): for a rack kind the rack's own settings, for anything mounted in a rack the device section
 * (label, entities, notes, serial, asset, power switch, Locate). Null for every other piece.
 */
export default function RackInspector({ item }: { item: Item }) {
  if (CATALOG[item.kind]?.rack) return <RackMetaSection item={item} />;
  if (item.mount || CATALOG[item.kind]?.gear) return <RackInspectorGear item={item} />;
  return null;
}
