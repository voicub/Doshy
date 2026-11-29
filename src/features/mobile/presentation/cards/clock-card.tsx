'use client';
import { CalendarBlankIcon } from '@phosphor-icons/react';
import { useEffect, useMemo, useState } from 'react';
import { useCalendar } from '@/features/calendar/application/calendar.store';
import { chipText, nextUp } from '@/features/calendar/domain/calendar.utils';
import {
  cleanClockZone,
  clockParts,
  clockZoneLabel,
  dayWord,
  type ClockHours,
} from '@/features/mobile/domain/mobile-clock.utils';
import { cardOption } from '@/features/mobile/domain/mobile-cards.utils';
import { useMobile, type CardProps } from '@/features/mobile/presentation/mobile-card.context';
import './mobile-clock.css';

const CALENDAR_REFRESH_MS = 300_000;

/** The current time, ticking on the second or minute boundary (not every 16 ms), and not at all while the page is hidden. */
function useClockNow(everySecond: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const step = everySecond ? 1000 : 60_000;
    let timer = 0;
    const tick = () => {
      setNow(Date.now());
      timer = window.setTimeout(tick, step - (Date.now() % step) + 5);
    };
    const wake = () => {
      clearTimeout(timer);
      if (document.visibilityState === 'visible') tick();
    };
    wake();
    document.addEventListener('visibilitychange', wake);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [everySecond]);
  return now;
}

/** Digits are keyed by their value, so a new digit is a new element and slides in (the motion level decides whether the CSS animates it). */
function Face({
  hour,
  minute,
  second,
  period,
}: {
  hour: string;
  minute: string;
  second?: string;
  period: string;
}) {
  const pair = (s: string, k: string) => (
    <span className="mvc-pair">
      {[...s].map((c, i) => (
        <span key={`${k}${i}${c}`} className="mvc-d">
          {c}
        </span>
      ))}
    </span>
  );
  return (
    <span className="mvc-face">
      {pair(hour, 'h')}
      <span className="mvc-colon" aria-hidden>
        :
      </span>
      {pair(minute, 'm')}
      {second !== undefined && (
        <>
          <span className="mvc-colon mvc-colon-s" aria-hidden>
            :
          </span>
          <span className="mvc-sec">{pair(second, 's')}</span>
        </>
      )}
      {period && <small className="mvc-period">{period}</small>}
    </span>
  );
}

/** The next calendar event as words ("Dentist, in 25 min"), from the same calendars as the top bar. Nothing is fetched in the configurator's preview. */
function useNextEvent(on: boolean, now: number): string {
  const { preview } = useMobile();
  const upcoming = useCalendar((s) => s.upcoming);
  useEffect(() => {
    if (!on || preview) return;
    const load = () => {
      if (document.visibilityState === 'visible') void useCalendar.getState().loadUpcoming();
    };
    load();
    const t = setInterval(load, CALENDAR_REFRESH_MS);
    document.addEventListener('visibilitychange', load);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', load);
    };
  }, [on, preview]);
  const next = useMemo(() => (on ? nextUp(upcoming, now) : null), [on, upcoming, now]);
  return next ? chipText(next, now) : '';
}

/** A big clock with smooth digits, the date, an optional second time zone and the next calendar event. */
export default function ClockCard({ card }: CardProps) {
  const seconds = cardOption(card, 'seconds') === true;
  const hours = (cardOption(card, 'hour12') ?? 'auto') as ClockHours;
  const zone = cleanClockZone(cardOption(card, 'tz'));
  const compact = cardOption(card, 'variant') === 'compact';
  const now = useClockNow(seconds);
  const mine = clockParts(now, { hours });
  const other = zone ? clockParts(now, { zone, hours }) : null;
  const event = useNextEvent(cardOption(card, 'event') === true, now);
  const words = `${mine.hour}:${mine.minute}${seconds ? `:${mine.second}` : ''}${mine.period ? ` ${mine.period}` : ''}`;
  return (
    <div className="mvc" data-variant={compact ? 'compact' : 'big'}>
      <p className="mvc-time" role="timer" aria-label={`The time is ${words}`}>
        <Face
          hour={mine.hour}
          minute={mine.minute}
          second={seconds ? mine.second : undefined}
          period={mine.period}
        />
      </p>
      {cardOption(card, 'date') === true && <p className="mvc-date">{mine.date}</p>}
      {other && (
        <p
          className="mvc-zone"
          aria-label={`${clockZoneLabel(zone)}: ${other.hour}:${other.minute}${other.period ? ` ${other.period}` : ''}, ${dayWord(other.day, mine.day).toLowerCase()}`}
        >
          <b aria-hidden>{clockZoneLabel(zone)}</b>
          <span aria-hidden>
            {other.hour}:{other.minute}
            {other.period && <small>{other.period}</small>}
          </span>
          <em aria-hidden>{dayWord(other.day, mine.day)}</em>
        </p>
      )}
      {event && (
        <p className="mvc-event">
          <CalendarBlankIcon size={16} aria-hidden />
          <span>{event}</span>
        </p>
      )}
    </div>
  );
}
