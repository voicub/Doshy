import type { ReactNode } from 'react';
import type { Option } from '@/features/automations/domain/automation-choices.utils';

const toggle = (list: string[], v: string) =>
  list.includes(v) ? list.filter((x) => x !== v) : [...list, v];

export function Select({
  label,
  value,
  options,
  onChange,
  children,
}: {
  label: string;
  value: string;
  options: Option[];
  onChange: (v: string) => void;
  children?: ReactNode;
}) {
  return (
    <label className="am-field">
      <span className="label">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {!options.some((o) => o.entity === value) && <option value="">Choose...</option>}
        {options.map((o) => (
          <option key={o.entity} value={o.entity}>
            {o.room === 'Elsewhere' ? o.name : `${o.name} (${o.room})`}
          </option>
        ))}
      </select>
      {children}
    </label>
  );
}

export function Chips({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Option[];
  value: string[];
  onChange: (v: string[]) => void;
}) {
  return (
    <div className="am-field" role="group" aria-label={label}>
      <span className="label">{label}</span>
      <div className="eb-chips">
        {options.map((o) => (
          <button
            key={o.entity}
            type="button"
            className="eb-chip"
            aria-pressed={value.includes(o.entity)}
            onClick={() => onChange(toggle(value, o.entity))}
          >
            {o.name}
          </button>
        ))}
        {!options.length && <span className="field-note">None linked in this plan.</span>}
      </div>
    </div>
  );
}
