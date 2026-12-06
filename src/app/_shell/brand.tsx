'use client';

import { useHomeLabel } from '@/features/homes/application/homes.store';
import PlanSwitcher from '@/features/plans/presentation/plan-switcher';
import type { PlansIntent } from '@/features/plans/domain/plans-intent.model';
import './brand.css';
import '@/core/components/ui/home-chip.css';

export type HaStatus = 'loading' | 'online' | 'offline';
const TEXT: Record<HaStatus, string> = {
  loading: 'connecting',
  online: 'online',
  offline: 'offline',
};
const CLASS: Record<HaStatus, string> = { loading: 'wait', online: 'ok', offline: 'err' };

/** The top-left corner: the wordmark, the plan switcher (which plan is on screen, and a list to change it) and the Home Assistant link status. */
export default function Brand({
  status,
  entities,
  onPlans,
}: {
  status: HaStatus;
  entities: number;
  onPlans: (intent?: PlansIntent) => void;
}) {
  const home = useHomeLabel(); // null while there is only one home: the chip reads as it always did
  const label = `Home Assistant ${TEXT[status]}${home ? `, ${home}` : ''}`;
  // a healthy link with one home is just a green dot beside the plan chip; anything else gets its words under the row
  const quiet = status === 'online' && !home;
  return (
    <div className="brand">
      <div className="brand-row">
        <span className="reactor" aria-hidden />
        <h1 className="wordmark">DOSHY</h1>
        <PlanSwitcher onNew={() => onPlans({ do: 'new' })} onManage={() => onPlans()} />
        {quiet && (
          <span
            className={`ha-dot ${CLASS[status]}`}
            role="status"
            aria-label={label}
            title={label}
          />
        )}
      </div>
      {!quiet && (
        <div className={`ha ${CLASS[status]}`} role="status" aria-label={label}>
          <i className="dot" />
          <span>{`Home Assistant ${TEXT[status]}`}</span>
          {home && <span className="ha-home" title={home}>{`· ${home}`}</span>}
          {status === 'online' && <span>{`${entities} devices`}</span>}
        </div>
      )}
    </div>
  );
}
