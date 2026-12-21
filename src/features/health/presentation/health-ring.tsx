'use client';
import { useEffect, useState } from 'react';
import { goalInput, goalToInput } from '@/features/health/domain/health-goals.utils';
import { formatNumber } from '@/features/health/domain/health-format.utils';
import { METRIC_BY_ID } from '@/features/health/domain/health-metrics.constants';
import type { Ring } from '@/features/health/domain/health-summary.utils';
import { display } from '@/features/health/domain/health-units.utils';
import { MASK } from '@/features/health/domain/health-privacy.utils';
import type { UnitSystem } from '@/features/health/domain/health.model';

const R = 26;
const C = 2 * Math.PI * R;

/** The number in the middle of a ring and the goal under it, both in the unit the goal is typed in (km, hours, litres), so "0.46 of 5 km" reads as one sentence. */
function ringText(ring: Ring, system: UnitSystem): { value: string; unit: string; goal: string } {
  const input = goalInput(ring.metric, system);
  const goal = goalToInput(ring.metric, ring.goal, system);
  const digits = ring.metric === 'distance' ? 2 : input && input.per > 1 ? 1 : 0;
  const unit =
    input && input.per > 1
      ? input.unit
      : display(METRIC_BY_ID[ring.metric].base, ring.value, system).unit;
  const value = input ? ring.value / input.per : ring.value;
  return {
    value: formatNumber(value, digits),
    unit,
    goal: `${formatNumber(goal, digits)}${input && input.per > 1 ? ` ${input.unit}` : ''}`,
  };
}

/**
 * One activity ring: an arc for the progress towards the goal, the number inside, the name and the goal under it. The arc fills once when it appears (the duration tokens are zero on Eco
 * and with reduced motion, so there it is simply drawn). With `hidden` the ring is only its track and says nothing.
 */
export function RingGauge({
  ring,
  hidden,
  system,
}: {
  ring: Ring;
  hidden: boolean;
  system: UnitSystem;
}) {
  const def = METRIC_BY_ID[ring.metric];
  const [filled, setFilled] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setFilled(true));
    return () => cancelAnimationFrame(id);
  }, []);
  const t = ringText(ring, system);
  const progress = hidden || !filled ? 0 : ring.progress;
  return (
    <figure
      className="hlt-ring"
      data-reached={!hidden && ring.reached ? 'true' : undefined}
      data-carried={!hidden && ring.carried ? 'true' : undefined}
      aria-label={
        hidden ? `${def.label}, values hidden` : `${def.label} ${t.value} ${t.unit} of ${t.goal}`
      }
    >
      <div className="hlt-ring-dial" aria-hidden>
        <svg viewBox="0 0 64 64">
          <circle className="hlt-ring-track" cx="32" cy="32" r={R} />
          <circle
            className="hlt-ring-arc"
            cx="32"
            cy="32"
            r={R}
            strokeDasharray={C}
            strokeDashoffset={C * (1 - progress)}
            transform="rotate(-90 32 32)"
          />
        </svg>
        <span className="hlt-ring-num">{hidden ? MASK : t.value}</span>
      </div>
      <figcaption>
        <span className="eyebrow">{def.label}</span>
        <span className="hlt-ring-sub">
          {hidden ? '' : `${t.unit ? `${t.unit}, ` : ''}of ${t.goal}`}
        </span>
        {!hidden && ring.carried && <span className="hlt-ring-sub">from yesterday</span>}
      </figcaption>
    </figure>
  );
}

/** The rings of one person: only the ones that have data. */
export default function HealthRings({
  rings,
  hidden,
  system,
}: {
  rings: Ring[];
  hidden: boolean;
  system: UnitSystem;
}) {
  if (!rings.length) return null;
  return (
    <div className="hlt-rings" role="group" aria-label="Today">
      {rings.map((r) => (
        <RingGauge key={r.metric} ring={r} hidden={hidden} system={system} />
      ))}
    </div>
  );
}
