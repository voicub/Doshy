'use client';
import { LightbulbIcon, UsersIcon } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { useNow } from '@/core/hooks/use-now';
import { kioskIdle } from '@/features/mobile/domain/mobile-layout.utils';
import { isHome, shortNumber, weatherWords } from '@/features/mobile/domain/mobile-view.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { weatherIcon } from '@/features/mobile/domain/weather-icons.utils';

const CHECK_MS = 5_000;
const MINUTE_MS = 60_000;
/** Pixels the clock is nudged per minute step, so a wall display never burns one picture in. */
const DRIFT_PX = 4;
const DRIFT_STEPS = 7;

/** Quiet and large: the clock, the date and three glances, instead of a dashboard nobody is touching. */
function Glance({ onWake }: { onWake: () => void }) {
  const now = useNow(MINUTE_MS);
  const states = useStore((s) => s.states); // derived here: a selector that builds an array would never be "the same" to the store
  const all = Object.values(states);
  const wx = all.find((e) => e.entity_id.startsWith('weather.'));
  const people = all.filter((e) => e.entity_id.startsWith('person.'));
  const lights = all.filter((e) => e.entity_id.startsWith('light.') && e.state === 'on').length;
  const date = new Date(now);
  const Weather = weatherIcon(wx?.state);
  const temp = shortNumber(wx?.attributes.temperature);
  const drift = ((date.getMinutes() % DRIFT_STEPS) - 3) * DRIFT_PX;
  return (
    <div
      className="mv-kiosk"
      role="button"
      tabIndex={0}
      aria-label="Wake the dashboard"
      onPointerDown={onWake}
      onKeyDown={onWake}
    >
      <div className="mv-kiosk-in" style={{ transform: `translate3d(${drift}px, ${-drift}px, 0)` }}>
        <time className="mv-kiosk-time" dateTime={date.toISOString()}>
          {date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </time>
        <p className="mv-kiosk-date">
          {date.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}
        </p>
        <ul className="mv-kiosk-glance">
          {wx && temp !== null && (
            <li>
              <Weather size={28} weight="duotone" aria-hidden />
              <b>{temp}°</b>
              <small>{weatherWords(wx.state)}</small>
            </li>
          )}
          {people.length > 0 && (
            <li>
              <UsersIcon size={28} weight="duotone" aria-hidden />
              <b>{people.filter(isHome).length}</b>
              <small>of {people.length} home</small>
            </li>
          )}
          <li>
            <LightbulbIcon size={28} weight="duotone" aria-hidden />
            <b>{lights}</b>
            <small>{lights === 1 ? 'light on' : 'lights on'}</small>
          </li>
        </ul>
        <p className="mv-kiosk-hint">Touch to wake</p>
      </div>
    </div>
  );
}

/** Wall display mode (`?kiosk=1`): after `idleMinutes` without a touch the page turns into the large clock with a few glances; any touch brings the dashboard back. */
export default function MobileKiosk({ idleMinutes }: { idleMinutes: number }) {
  const [idle, setIdle] = useState(false);

  useEffect(() => {
    if (idle) return;
    let last = Date.now();
    const poke = () => {
      last = Date.now();
    };
    const events = ['pointerdown', 'pointermove', 'keydown', 'wheel'] as const;
    for (const e of events) window.addEventListener(e, poke, { passive: true });
    const timer = setInterval(() => {
      if (kioskIdle(last, Date.now(), idleMinutes)) setIdle(true);
    }, CHECK_MS);
    return () => {
      clearInterval(timer);
      for (const e of events) window.removeEventListener(e, poke);
    };
  }, [idle, idleMinutes]);

  return idle ? (
    <Glance
      onWake={() => {
        setIdle(false);
      }}
    />
  ) : null;
}
