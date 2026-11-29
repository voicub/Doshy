'use client';
import type { CSSProperties } from 'react';
import { formatPower } from '@/features/energy/domain/flows.utils';
import type { DayBar, Seg } from '@/features/mobile/domain/mobile-energy.utils';

/** One whole drawn as side-by-side pieces. Each piece is a full-width rect moved and scaled, so a new reading only changes transforms. */
function Stack({ segs }: { segs: Seg[] }) {
  const starts = segs.map((_, i) => segs.slice(0, i).reduce((n, s) => n + s.share * 100, 0));
  return (
    <svg className="mef-stack" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden>
      <rect className="mef-seg-bg" width="100" height="10" />
      {segs.map((s, i) => (
        <rect
          key={s.id}
          className="mef-seg"
          width="100"
          height="10"
          style={{ transform: `translateX(${starts[i]}px) scaleX(${s.share})`, fill: s.color }}
        />
      ))}
    </svg>
  );
}

function Split({ title, segs, quiet }: { title: string; segs: Seg[]; quiet: string }) {
  return (
    <div className="mef-split">
      <h3>{title}</h3>
      {segs.length === 0 ? (
        <p className="mef-quiet">{quiet}</p>
      ) : (
        <>
          <Stack segs={segs} />
          <ul className="mef-legend">
            {segs.map((s) => (
              <li key={s.id} style={{ '--fc': s.color } as CSSProperties}>
                <i aria-hidden />
                <span>{s.label}</span>
                <b>{formatPower(s.watts)}</b>
                <small>{Math.round(s.share * 100)}%</small>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** The compact variant: where the power comes from and where it goes, right now. */
export function SupplyUse({ supply, use }: { supply: Seg[]; use: Seg[] }) {
  return (
    <div className="mef-splits">
      <Split title="Where it comes from" segs={supply} quiet="Nothing is producing right now." />
      <Split title="Where it goes" segs={use} quiet="Nothing is using power right now." />
    </div>
  );
}

/** Today's totals as bars, each as long as its share of the biggest. */
export function DayBars({ bars, cost }: { bars: DayBar[]; cost?: string }) {
  if (!bars.length) return null;
  return (
    <div className="mef-day">
      <h3>Today</h3>
      <ul>
        {bars.map((b) => (
          <li key={b.id} style={{ '--fc': b.color } as CSSProperties}>
            <span>{b.label}</span>
            <span className="mef-bar" aria-hidden>
              <i style={{ transform: `scaleX(${b.share})` }} />
            </span>
            <b>{b.text}</b>
          </li>
        ))}
        {cost && (
          <li className="mef-cost">
            <span>Bought today costs</span>
            <span />
            <b>{cost}</b>
          </li>
        )}
      </ul>
    </div>
  );
}
