'use client';
import { XIcon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { roomAreaIds, type HaArea } from '@/features/devices/domain/ha-areas.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Plan } from '@/features/plans/domain/plan.model';
import EntityPicker from '@/features/devices/presentation/entity-picker';
import MonoLabel from '@/core/components/ui/mono-label';

/** Area ids of every room within `reach` metres of a point (a wall's centre line sits just outside its rooms' floors). */
export function areasNear(
  plan: Plan,
  p: { x: number; y: number },
  areas: HaArea[],
  reach: number,
): string[] {
  const rooms = plan.rooms.filter(
    (r) =>
      p.x >= r.x - reach &&
      p.x <= r.x + r.w + reach &&
      p.y >= r.y - reach &&
      p.y <= r.y + r.h + reach,
  );
  return [...new Set(rooms.flatMap((r) => roomAreaIds(plan, r, areas)))];
}

/** Rarely used options: folded under "More" on compact screens, shown as they were everywhere else. */
export function More({ tiny, children }: { tiny: boolean; children: ReactNode }) {
  return tiny ? (
    <details className="link-more">
      <summary>More</summary>
      {children}
    </details>
  ) : (
    <>{children}</>
  );
}

/** A list of linked entities: the chosen ones with a remove button, then a picker that adds one more. */
export function EntityList({
  label,
  values,
  onChange,
  domains,
  preferAreas,
}: {
  label: string;
  values: string[];
  onChange: (v: string[] | undefined) => void;
  domains: readonly string[];
  preferAreas: readonly string[];
}) {
  const states = useStore((s) => s.states);
  const set = (next: string[]) => onChange(next.length ? next : undefined);
  return (
    <div className="field">
      <MonoLabel>{label}</MonoLabel>
      {values.map((id) => (
        <div key={id} className="entity-current">
          <span>
            <b>{states[id]?.attributes.friendly_name ?? id}</b>
            <small>
              {id}
              {states[id] ? ` / ${states[id].state}` : ' / not found'}
            </small>
          </span>
          <button
            type="button"
            className="icon-btn"
            aria-label={`Remove ${id}`}
            onClick={() => set(values.filter((v) => v !== id))}
          >
            <XIcon size={12} />
          </button>
        </div>
      ))}
      <EntityPicker
        label={`Add ${label.toLowerCase()}`}
        onChange={(v) => v && !values.includes(v) && set([...values, v])}
        domains={domains}
        preferAreas={preferAreas}
      />
    </div>
  );
}
