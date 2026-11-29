'use client';
import { CheckIcon } from '@phosphor-icons/react';
import { useId } from 'react';
import { useEchoText } from '@/core/hooks/use-echo-text';
import { useActivePlan } from '@/features/plans/application/active-plan.store';
import {
  MAX_NAME,
  MOBILE_ACCENTS,
  type MobileAccent,
  type MobileDashboard,
  type MobileDensity,
  type MobileView,
} from '@/features/mobile/domain/mobile-dashboard.model';
import MonoLabel from '@/core/components/ui/mono-label';
import { PLAN_COLORS, PLAN_ICONS, PlanGlyph } from '@/features/plans/presentation/plan-glyph';

type Settings = Pick<
  MobileDashboard,
  'name' | 'icon' | 'columns' | 'planId' | 'accent' | 'density' | 'view'
>;

const ACCENT_LABEL: Record<MobileAccent, string> = {
  '': 'Theme colour',
  cyan: 'Cyan',
  green: 'Green',
  amber: 'Amber',
  orange: 'Orange',
  pink: 'Pink',
  violet: 'Violet',
};
const swatch = (a: MobileAccent): string | undefined =>
  PLAN_COLORS.find((c) => c.label.toLowerCase() === a)?.value;
const DENSITY: { value: MobileDensity; label: string; hint: string }[] = [
  { value: 'comfortable', label: 'Comfortable', hint: 'Bigger tiles, easier to hit.' },
  { value: 'compact', label: 'Compact', hint: 'More on one screen.' },
];

const VIEWS: { value: MobileView; label: string; hint: string }[] = [
  { value: 'cards', label: 'Cards', hint: 'The grid of cards.' },
  { value: 'table', label: 'Table', hint: 'One sortable table of every device on the cards.' },
  {
    value: 'both',
    label: 'Both, with a switch',
    hint: 'Cards first, a switch at the top shows the table.',
  },
];

/** Name, icon, columns, the plan the cards draw rooms from, and the look (accent colour, density) of one mobile dashboard. */
export default function MobileSettings({
  d,
  onChange,
}: {
  d: Settings;
  onChange: (patch: Partial<Settings>) => void;
}) {
  const nameId = useId();
  const planId = useId();
  const plans = useActivePlan((s) => s.list) ?? [];
  const [name, setName] = useEchoText(d.name);
  const empty = name.trim() === '';
  return (
    <div className="mc-settings">
      <div className="field">
        <label htmlFor={nameId}>
          <MonoLabel>Name</MonoLabel>
        </label>
        <input
          id={nameId}
          value={name}
          maxLength={MAX_NAME}
          aria-invalid={empty}
          onChange={(e) => {
            setName(e.target.value);
            if (e.target.value.trim()) onChange({ name: e.target.value.trim() });
          }}
        />
        {empty && <small className="field-note warn">Give the dashboard a name.</small>}
      </div>
      <div className="mc-size" role="radiogroup" aria-label="Icon">
        <MonoLabel>Icon</MonoLabel>
        <div className="pl-grid">
          {PLAN_ICONS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={d.icon === key}
              aria-label={label}
              title={label}
              className="pl-icon"
              onClick={() => onChange({ icon: key })}
            >
              <PlanGlyph icon={key} color="" size={22} />
            </button>
          ))}
        </div>
      </div>
      <div className="mc-size" role="radiogroup" aria-label="Columns">
        <MonoLabel>Columns</MonoLabel>
        <div className="mc-seg">
          {([1, 2, 3, 4] as const).map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={d.columns === n}
              onClick={() => onChange({ columns: n })}
            >
              {n}
            </button>
          ))}
        </div>
        <small className="field-note">
          A phone looks best with 1 or 2; a tablet or wall display can take 3 or 4.
        </small>
      </div>
      <div className="field">
        <label htmlFor={planId}>
          <MonoLabel>Rooms come from</MonoLabel>
        </label>
        <select
          id={planId}
          value={d.planId ?? ''}
          onChange={(e) =>
            onChange({ planId: e.target.value === '' ? null : Number(e.target.value) })
          }
        >
          <option value="">Home Assistant areas</option>
          {plans.map((p) => (
            <option key={p.id} value={p.id}>{`Plan: ${p.name}`}</option>
          ))}
        </select>
        <small className="field-note">
          A plan adds its own rooms, scenes and links to the cards.
        </small>
      </div>
      <div className="mc-size" role="radiogroup" aria-label="Show as">
        <MonoLabel>Show as</MonoLabel>
        <div className="mc-seg">
          {VIEWS.map((o) => (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={d.view === o.value}
              title={o.hint}
              onClick={() => onChange({ view: o.value })}
            >
              {o.label}
            </button>
          ))}
        </div>
        <small className="field-note">{VIEWS.find((o) => o.value === d.view)?.hint}</small>
      </div>
      <div className="mc-size" role="radiogroup" aria-label="Accent colour">
        <MonoLabel>Accent colour</MonoLabel>
        <div className="pl-grid">
          {MOBILE_ACCENTS.map((a) => (
            <button
              key={a || 'theme'}
              type="button"
              role="radio"
              aria-checked={d.accent === a}
              aria-label={ACCENT_LABEL[a]}
              title={ACCENT_LABEL[a]}
              className={`pl-swatch ${a ? '' : 'none'}`}
              style={a ? { background: swatch(a) } : undefined}
              onClick={() => onChange({ accent: a })}
            >
              {d.accent === a && <CheckIcon size={14} weight="bold" aria-hidden />}
            </button>
          ))}
        </div>
      </div>
      <div className="mc-size" role="radiogroup" aria-label="Density">
        <MonoLabel>Density</MonoLabel>
        <div className="mc-seg">
          {DENSITY.map((o) => (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={d.density === o.value}
              title={o.hint}
              onClick={() => onChange({ density: o.value })}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
