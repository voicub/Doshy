'use client';
import { useEffect } from 'react';
import { hm, chipText, fmtDay, nextUp } from '@/features/calendar/domain/calendar.utils';
import { climateIds, climateInfo, roomTemps } from '@/features/appliances/domain/climate.utils';
import { WAKE_EVENT } from '@/core/lib/display.utils';
import { useDisplay } from '@/core/lib/display.store';
import { useAreas } from '@/features/devices/application/ha-areas.store';
import { useStore } from '@/features/plans/application/plans.store';
import { useCalendar } from '@/features/calendar/application/calendar.store';
import { useNow } from '@/core/hooks/use-now';
import { pixelShift } from '@/features/wall-display/domain/wall.utils';
import './screensaver.css';

const TICK_MS = 20_000; // the clock shows minutes: no need to wake the Pi every second
const SHIFT_MS = 60_000; // the face moves a few pixels every minute, so the fixed rules and letters never burn into the panel

/** The room temperature: the first thermostat that reports one, else the first room sensor. */
function indoorTemp(): number | null {
  const { states, plan } = useStore.getState();
  for (const id of climateIds(states)) {
    const c = climateInfo(states[id]).current;
    if (typeof c === 'number' && Number.isFinite(c)) return c;
  }
  const { entityArea, areas } = useAreas.getState();
  return roomTemps(plan, states, entityArea, areas)[0]?.value ?? null;
}

function facts(now: number) {
  const next = nextUp(useCalendar.getState().upcoming, now);
  const temp = indoorTemp();
  return {
    time: hm(new Date(now)),
    day: fmtDay(new Date(now)),
    temp: temp === null ? null : `${temp.toFixed(1)} °C`,
    next: next ? chipText(next, now) : null,
  };
}

function Clock() {
  const now = useNow(TICK_MS);
  const f = facts(now);
  const p = pixelShift(now / SHIFT_MS);
  useEffect(() => void useCalendar.getState().loadUpcoming(), []);
  return (
    <div className="saver-face" style={{ translate: `${p.x}px ${p.y}px` }}>
      <span className="saver-time">{f.time}</span>
      <span className="saver-day">{f.day}</span>
      {f.temp && <span className="saver-line">Indoor {f.temp}</span>}
      {f.next && <span className="saver-line saver-next">{f.next}</span>}
    </div>
  );
}

/** The screensaver: a dark full-screen cover (calm clock, room temperature, next event) while the idle timer says so (src/features/wall-display/presentation/kiosk-touch.tsx). A touch or a key wakes it. */
export default function Screensaver() {
  const idle = useDisplay((s) => s.idle);
  const style = useDisplay((s) => s.style);
  if (!idle) return null;
  return (
    <button
      type="button"
      className="saver"
      data-style={style}
      aria-label="Screensaver. Touch to wake up."
      onClick={() => window.dispatchEvent(new Event(WAKE_EVENT))}
      autoFocus
    >
      {style === 'clock' && <Clock />}
    </button>
  );
}
