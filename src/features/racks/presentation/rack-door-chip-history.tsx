'use client';
import { useEffect, useMemo, useState } from 'react';
import { useReplay } from '@/features/replay/application/replay.store';
import { useHistorySeries } from '@/features/time-machine/application/history-series.service';
import { useStore } from '@/features/plans/application/plans.store';
import { doorHistoryStrip, type DoorSample } from '@/features/racks/domain/rack-door.utils';

const HOURS = 24;
const BUCKETS = 48;
const ROUND_MS = 5 * 60_000;
const CELL_W = 6;
const CELL_H = 14;

/** A clock that moves in whole steps of five minutes, so the history window (and its request) stays the same between them. */
function useRoundedNow(): number {
  const [now, setNow] = useState(() => Math.ceil(Date.now() / ROUND_MS) * ROUND_MS);
  useEffect(() => {
    const id = window.setInterval(
      () => setNow(Math.ceil(Date.now() / ROUND_MS) * ROUND_MS),
      ROUND_MS,
    );
    return () => window.clearInterval(id);
  }, []);
  return now;
}

/**
 * The last 24 hours of one door contact as a strip of 48 cells (30 minutes each): open cells in the warning colour, unknown ones hatched. It asks the history layer only while mounted
 * (the panel is open) and a contact is linked; during a replay the window ends at the replayed moment.
 */
export default function RackDoorHistory({ entity }: { entity: string }) {
  const live = useRoundedNow();
  const at = useReplay((s) => (s.replaying ? s.at : null));
  const to = at === null ? live : Math.ceil(at / ROUND_MS) * ROUND_MS;
  const entities = useMemo(() => [entity], [entity]);
  const load = useHistorySeries(entities, to - HOURS * 3_600_000, to, { points: 240 });
  // the history is read once per five minutes: a change since then is in the live state, so the strip ends with it
  const nowState = useStore((s) => (at === null ? s.states[entity]?.state : undefined));
  const nowSince = useStore((s) => (at === null ? s.states[entity]?.last_changed : undefined));
  const strip = useMemo(() => {
    const s = load.bundle?.series[entity];
    if (!s || s.kind !== 'state') return null;
    const samples: DoorSample[] = s.t.map((t, i) => ({ t, s: s.s[i] }));
    const changed = nowSince ? Date.parse(nowSince) : NaN;
    if (nowState && Number.isFinite(changed) && changed > (s.t[s.t.length - 1] ?? 0))
      samples.push({ t: changed, s: nowState });
    return doorHistoryStrip(samples, to, HOURS, BUCKETS);
  }, [load.bundle, entity, to, nowState, nowSince]);

  if (load.status === 'error')
    return (
      <p className="hint" role="status">
        The history could not be read.{' '}
        <button type="button" className="btn" onClick={load.retry}>
          Try again
        </button>
      </p>
    );
  if (!strip)
    return (
      <p className="hint">
        {load.status === 'ready'
          ? 'No open or closed record for this contact.'
          : 'Reading the last 24 hours'}
      </p>
    );
  const text = strip.openMinutes
    ? `Open for ${strip.openMinutes} min in the last ${HOURS} hours.`
    : `Closed for the last ${HOURS} hours.`;
  return (
    <figure className="rk-hist">
      <svg
        className="rk-hist-svg"
        viewBox={`0 0 ${BUCKETS * CELL_W} ${CELL_H}`}
        role="img"
        aria-label={text}
        preserveAspectRatio="none"
      >
        {strip.cells.map((c, k) => (
          <rect
            key={k}
            className={`rk-hist-cell${c.open ? ' is-open' : c.unknown ? ' is-unknown' : ''}`}
            x={k * CELL_W}
            y={0}
            width={CELL_W - 1}
            height={CELL_H}
          />
        ))}
      </svg>
      <figcaption>
        <span>{HOURS} h ago</span>
        <b>{text}</b>
        <span>{at === null ? 'Now' : 'Then'}</span>
      </figcaption>
    </figure>
  );
}
