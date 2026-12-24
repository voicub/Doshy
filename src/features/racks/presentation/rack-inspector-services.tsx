'use client';
import { PlusIcon } from '@phosphor-icons/react';
import { useId, useMemo, useState } from 'react';
import Eyebrow from '@/core/components/ui/eyebrow';
import EntityPicker from '@/features/devices/presentation/entity-picker';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';
import { rackPatch, useRackEditable } from '@/features/racks/application/use-rack-edit';
import { addService } from '@/features/racks/domain/rack-service-ops.utils';
import {
  serviceSummary,
  serviceViews,
  type ServiceView,
} from '@/features/racks/domain/rack-service.utils';
import { MAX_LABEL, MAX_SERVICES, type ServiceKind } from '@/features/racks/domain/rack.model';
import Row, { KindSelect, SERVICE_DOMAINS, type Apply } from './rack-inspector-service-row';
import './rack-inspector.css';

/** The views of a device's services, live. A poll that changes no state word or reading does not render the section again: the selector compares one signature string. */
function useServiceViews(item: Item): ServiceView[] {
  const signature = useStore((s) =>
    serviceViews(item, s.states)
      .map((v) => `${v.state}:${v.readings.map((c) => `${c.text}${c.level}`).join(',')}`)
      .join('|'),
  );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => serviceViews(item, useStore.getState().states), [item.services, signature]);
}

function AddService({ item, apply }: { item: Item; apply: Apply }) {
  const [label, setLabel] = useState('');
  const [kind, setKind] = useState<ServiceKind>('vm');
  const [entity, setEntity] = useState<string | undefined>();
  const id = useId();
  const add = () => {
    const edit = addService(item, { label, kind, ...(entity ? { entity } : {}) });
    apply(edit);
    if ('services' in edit) {
      setLabel('');
      setEntity(undefined);
    }
  };
  return (
    <div className="rk-svc-add" role="group" aria-label="Add a service">
      <div className="field rk-field">
        <label htmlFor={id}>
          <Eyebrow>New service</Eyebrow>
        </label>
        <input
          id={id}
          type="text"
          value={label}
          maxLength={MAX_LABEL}
          placeholder="Name, e.g. Home Assistant"
          onChange={(e) => setLabel(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
        />
      </div>
      <KindSelect label="Kind" value={kind} onChange={setKind} />
      <EntityPicker
        label="Status entity (optional)"
        value={entity}
        onChange={setEntity}
        domains={SERVICE_DOMAINS}
        fit={SERVICE_DOMAINS}
      />
      <button type="button" className="btn" onClick={add}>
        <PlusIcon size={14} aria-hidden /> Add service
      </button>
    </div>
  );
}

/**
 * What runs on a device (Proxmox guests, TrueNAS apps, system services): a summary, then a row per service with its state as a shape and a word, the label and its kind icon. A press
 * opens the status entity's more-info; the caret opens the detail (kind, readings, note) and, when editing, rename, kind, status entity and remove. Every edit is one undo step through
 * `rack-service-ops.utils.ts` and `rackPatch`; a refusal (a duplicate name, a 25th) is said in words. Read-only pages show the list and no controls.
 */
export default function RackServices({ item }: { item: Item }) {
  const editable = useRackEditable();
  const views = useServiceViews(item);
  const [reason, setReason] = useState('');
  if (!views.length && !editable) return null;
  const down = views.filter((v) => v.state === 'stopped').length;
  const apply: Apply = (edit) => {
    if ('reason' in edit) return setReason(edit.reason);
    setReason('');
    rackPatch(item.id, { services: edit.services });
  };
  return (
    <div className="field rk-svcs" role="group" aria-label="Services">
      <Eyebrow>Services</Eyebrow>
      {views.length > 0 && (
        <>
          <p className={`rk-svc-sum${down ? ' is-bad' : ''}`}>
            {serviceSummary(views)}
            {down ? `, ${down} stopped: needs attention` : ''}
          </p>
          <ul className="rk-svc-list">
            {views.map((v) => (
              <Row key={v.label} item={item} view={v} editable={editable} apply={apply} />
            ))}
          </ul>
        </>
      )}
      {editable && views.length < MAX_SERVICES && <AddService item={item} apply={apply} />}
      {reason && (
        <small className="field-note" role="status">
          {reason}
        </small>
      )}
      {!views.length && (
        <small className="field-note">
          VMs, containers and apps that run on this device: list them and link a status entity to
          see which are up.
        </small>
      )}
    </div>
  );
}
