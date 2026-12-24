'use client';
import {
  CaretDownIcon,
  CubeIcon,
  DatabaseIcon,
  DesktopTowerIcon,
  GearSixIcon,
  SquaresFourIcon,
  XIcon,
  type Icon,
} from '@phosphor-icons/react';
import { useId, useState } from 'react';
import Eyebrow from '@/core/components/ui/eyebrow';
import { DEVICE_EVENT } from '@/features/devices/domain/service-actions.utils';
import EntityPicker from '@/features/devices/presentation/entity-picker';
import type { Item } from '@/features/plans/domain/plan.model';
import {
  removeService,
  renameService,
  setServiceEntity,
  setServiceKind,
  type ServiceEdit,
} from '@/features/racks/domain/rack-service-ops.utils';
import {
  SERVICE_KIND_WORD,
  type ServiceState,
  type ServiceView,
} from '@/features/racks/domain/rack-service.utils';
import { MAX_LABEL, SERVICE_KINDS, type ServiceKind } from '@/features/racks/domain/rack.model';
import RackText from './rack-field';
import './rack-inspector.css';

const KIND_ICON: Record<ServiceKind, Icon> = {
  vm: DesktopTowerIcon,
  container: CubeIcon,
  app: SquaresFourIcon,
  service: GearSixIcon,
  storage: DatabaseIcon,
};

/** What a service's status may be linked to. */
export const SERVICE_DOMAINS = ['binary_sensor', 'sensor', 'switch', 'update', 'device_tracker'];

/** The state by shape as well as colour: a dot running, a hollow ring unavailable, a triangle stopped, an up arrow when an update waits. */
function Marker({ state }: { state: ServiceState }) {
  return (
    <svg
      className={`rk-svc-mark is-${state}`}
      viewBox="0 0 12 12"
      width={12}
      height={12}
      aria-hidden
    >
      {state === 'running' && <circle cx={6} cy={6} r={4} fill="currentColor" />}
      {state === 'unavailable' && (
        <circle cx={6} cy={6} r={3.5} fill="none" stroke="currentColor" strokeWidth={1.5} />
      )}
      {state === 'stopped' && <polygon points="6,1.5 11,10.5 1,10.5" fill="currentColor" />}
      {state === 'update' && (
        <path
          d="M6 10.5V2.5M2.5 6 6 2.5 9.5 6"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

export function KindSelect({
  value,
  label,
  onChange,
}: {
  value: ServiceKind;
  label: string;
  onChange: (k: ServiceKind) => void;
}) {
  const id = useId();
  return (
    <div className="field rk-field">
      <label htmlFor={id}>
        <Eyebrow>{label}</Eyebrow>
      </label>
      <select
        id={id}
        className="rk-svc-select"
        value={value}
        onChange={(e) => onChange(e.target.value as ServiceKind)}
      >
        {SERVICE_KINDS.map((k) => (
          <option key={k} value={k}>
            {SERVICE_KIND_WORD[k]}
          </option>
        ))}
      </select>
    </div>
  );
}

export type Apply = (edit: ServiceEdit) => void;

function Detail({
  id,
  item,
  view,
  editable,
  apply,
}: {
  id: string;
  item: Item;
  view: ServiceView;
  editable: boolean;
  apply: Apply;
}) {
  const i = view.index;
  return (
    <div id={id} className="rk-svc-detail">
      <p className="rk-svc-kind">{SERVICE_KIND_WORD[view.kind]}</p>
      {view.readings.length > 0 && (
        <ul className="rk-svc-readings" aria-label="Readings">
          {view.readings.map((c) => (
            <li key={c.id} className={`rk-svc-chip is-${c.level}`}>
              {c.label} {c.text}
            </li>
          ))}
        </ul>
      )}
      {view.note && <p className="rk-svc-note">{view.note}</p>}
      {editable && (
        <>
          <RackText
            label="Name"
            value={view.label}
            max={MAX_LABEL}
            onCommit={(t) => apply(renameService(item, i, t))}
          />
          <KindSelect
            label="Kind"
            value={view.kind}
            onChange={(k) => apply(setServiceKind(item, i, k))}
          />
          <EntityPicker
            label="Status entity"
            value={view.entity}
            onChange={(e) => apply(setServiceEntity(item, i, e))}
            domains={SERVICE_DOMAINS}
            fit={SERVICE_DOMAINS}
          />
          {view.entity && <small className="rk-svc-id">{view.entity}</small>}
          <button
            type="button"
            className="btn"
            aria-label={`Remove ${view.label}`}
            onClick={() => apply(removeService(item, i))}
          >
            <XIcon size={14} aria-hidden /> Remove
          </button>
        </>
      )}
    </div>
  );
}

export default function Row({
  item,
  view,
  editable,
  apply,
}: {
  item: Item;
  view: ServiceView;
  editable: boolean;
  apply: Apply;
}) {
  const [open, setOpen] = useState(false);
  const detailId = useId();
  const KindIcon = KIND_ICON[view.kind];
  const entity = view.entity;
  const toggle = () => setOpen((o) => !o);
  return (
    <li className="rk-svc" data-state={view.state}>
      <div className="rk-svc-row">
        <button
          type="button"
          className="rk-svc-main"
          title={entity ? 'Open its Home Assistant card' : 'No status entity linked'}
          onClick={() =>
            entity
              ? window.dispatchEvent(new CustomEvent(DEVICE_EVENT, { detail: { entity } }))
              : toggle()
          }
        >
          <Marker state={view.state} />
          <KindIcon size={16} aria-hidden />
          <span className="rk-svc-label">{view.label}</span>
          <span className="rk-svc-word">{view.word}</span>
        </button>
        <button
          type="button"
          className="icon-btn rk-svc-caret"
          aria-expanded={open}
          aria-controls={detailId}
          aria-label={`Details of ${view.label}`}
          onClick={toggle}
        >
          <CaretDownIcon size={14} aria-hidden />
        </button>
      </div>
      {open && <Detail id={detailId} item={item} view={view} editable={editable} apply={apply} />}
    </li>
  );
}
