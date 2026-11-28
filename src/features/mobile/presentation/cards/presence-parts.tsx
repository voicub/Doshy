'use client';
import { SignInIcon, SignOutIcon } from '@phosphor-icons/react';
import type { CSSProperties } from 'react';
import {
  agoWords,
  gpsLevel,
  hourTicks,
  homeSegments,
  segmentBars,
  timelineSummary,
  type Change,
  type PresenceEvent,
  type PresencePerson,
} from '@/features/mobile/domain/mobile-presence.utils';
import { PRESENCE_HOURS } from '@/features/mobile/application/use-presence-history';

const HOUR_MS = 3_600_000;
const GPS_ARCS = [0, 1, 2];

/** A face: the person's letter on their colour. Home glows (and breathes at "full"), away is dimmed, a phone position adds a ring of up to three arcs by how exact it is. */
export function Avatar({
  person,
  color,
  size = 44,
}: {
  person: PresencePerson;
  color: string;
  size?: number;
}) {
  const level = gpsLevel(person.gps?.accuracy);
  return (
    <span
      className="mvp-av"
      data-place={person.place}
      style={{ '--pc': color, '--s': `${size}px` } as CSSProperties}
      aria-hidden
    >
      {person.gps && (
        <svg className="mvp-ring" viewBox="0 0 48 48">
          {GPS_ARCS.map((i) => (
            <circle
              key={i}
              className="mvp-arc"
              data-on={i < level ? '1' : undefined}
              cx="24"
              cy="24"
              r="22.5"
              pathLength="100"
              strokeDasharray="28 72"
              strokeDashoffset={-(i * 33.3 + 2.6)}
            />
          ))}
        </svg>
      )}
      <span className="mvp-letter">{person.letter}</span>
      {person.place === 'home' && <i className="mv-pulse" />}
    </span>
  );
}

/** The last arrivals and departures: "Anna arrived home, 12 min ago". */
export function Feed({ events, now }: { events: readonly PresenceEvent[]; now: number }) {
  if (!events.length)
    return <p className="mv-empty">Nobody arrived or left in the last {PRESENCE_HOURS} hours.</p>;
  return (
    <ul className="mvp-feed" aria-label="Arrivals and departures">
      {events.map((e) => {
        const Glyph = e.kind === 'arrived' || e.kind === 'zone-in' ? SignInIcon : SignOutIcon;
        return (
          <li key={`${e.entity}-${e.at}`} data-kind={e.kind}>
            <Glyph size={16} weight="bold" aria-hidden />
            <span>{e.text}</span>
            <time dateTime={new Date(e.at).toISOString()}>{agoWords(e.at, now)}</time>
          </li>
        );
      })}
    </ul>
  );
}

/** One person's last 24 hours as a bar: home in their colour, a zone, away, no data. The sentence for a screen reader says the same in words. */
export function Timeline({
  person,
  changes,
  now,
  color,
}: {
  person: PresencePerson;
  changes: readonly Change[];
  now: number;
  color: string;
}) {
  const from = now - PRESENCE_HOURS * HOUR_MS;
  const segments = homeSegments(changes, from, now);
  return (
    <div className="mvp-tl" style={{ '--pc': color } as CSSProperties}>
      <div
        className="mvp-tl-bar"
        role="img"
        aria-label={timelineSummary(person.name, segments, PRESENCE_HOURS)}
      >
        <div className="mvp-tl-in">
          {segmentBars(segments, from, now).map((s) => (
            <i
              key={s.start}
              data-place={s.place}
              style={{ left: `${s.x * 100}%`, width: `${s.w * 100}%` }}
            />
          ))}
        </div>
      </div>
      <div className="mvp-tl-ticks" aria-hidden>
        {hourTicks(from, now).map((t) => (
          <span key={t.label} style={{ left: `${t.x * 100}%` }}>
            {t.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/** The bar while the history is on its way: the same height, so the rows do not jump when it arrives. */
export const TimelineWait = () => (
  <div className="mvp-tl" role="status" aria-label="Loading the timeline">
    <div className="mvp-tl-bar mv-shimmer" />
  </div>
);
