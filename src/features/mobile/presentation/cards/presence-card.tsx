'use client';
import { useMemo, useRef, type ReactNode } from 'react';
import { cardOption } from '@/features/mobile/domain/mobile-cards.utils';
import {
  groupByRoom,
  headcount,
  headline,
  presenceEvents,
  presenceNow,
  sinceWords,
  type Grouped,
  type PresencePerson,
} from '@/features/mobile/domain/mobile-presence.utils';
import { colorOf, letterOf, prefsOf } from '@/features/presence/domain/presence-settings.model';
import {
  peopleOf,
  rememberRooms,
  resolveAll,
  type Resolution,
} from '@/features/presence/domain/presence.utils';
import { usePresence } from '@/features/presence/application/presence.store';
import { cardEntities } from '@/features/mobile/domain/mobile-view.utils';
import { useMobile, type CardProps } from '@/features/mobile/presentation/mobile-card.context';
import { Reveal, Tween } from '@/features/mobile/presentation/reveal';
import { openMapAt } from '@/features/mobile/application/mobile-nav.utils';
import { useNowTick } from '@/features/mobile/application/use-now-tick';
import { usePresenceHistory } from '@/features/mobile/application/use-presence-history';
import { Empty } from '@/features/mobile/presentation/tile';
import { Avatar, Feed, Timeline, TimelineWait } from './presence-parts';
import './mobile-presence.css';

const FEED_LIMIT = 5;
const round = (n: number) => String(Math.round(n));

type Section = { key: string; title: string; people: PresencePerson[]; room?: boolean };

/** The people in the order to draw: a section per room when rooms are known, else at home / away / can't tell. */
function sectionsOf(g: Grouped, byRoom: boolean): Section[] {
  const home = byRoom ? g.somewhere : [...g.rooms.flatMap((r) => r.people), ...g.somewhere];
  const rooms: Section[] = byRoom
    ? g.rooms.map((r) => ({ key: r.id, title: r.name, people: r.people, room: true }))
    : [];
  const list: Section[] = [
    ...rooms,
    {
      key: 'home',
      title: byRoom && g.rooms.length ? 'Home, room unknown' : 'At home',
      people: home,
    },
    { key: 'away', title: 'Away', people: g.away },
    { key: 'unknown', title: "Can't tell", people: g.unknown },
  ];
  return list.filter((s) => s.people.length > 0);
}

/** Who is where, from the person entities and (with a linked plan) the 3D home's own room resolver. */
function useWhere(ids: readonly string[]): Resolution[] {
  const { home } = useMobile();
  const prefs = usePresence((s) => s.people);
  const last = useRef(new Map<string, string>());
  return useMemo(() => {
    if (!home.plan?.rooms.length) return [];
    const mine = new Set(ids);
    const people = peopleOf(home.states, []).filter((p) => mine.has(p.entity));
    const out = resolveAll(
      people,
      { people: prefs },
      {
        layout: { rooms: home.plan.rooms, levels: home.plan.levels },
        states: home.states,
        areas: home.areas,
        entityArea: home.entityArea,
        last: last.current,
      },
    );
    rememberRooms(last.current, out);
    return out;
  }, [home, ids, prefs]);
}

function Row({
  person,
  color,
  room,
  now,
  tl,
  onOpen,
}: {
  person: PresencePerson;
  color: string;
  room?: string;
  now: number;
  tl: ReactNode;
  onOpen: () => void;
}) {
  const { preview } = useMobile();
  const since = sinceWords(person, now);
  const sub = [room ? `In ${room}` : '', since || person.label].filter(Boolean).join(' · ');
  return (
    <li className="mvp-row" data-place={person.place}>
      <button
        type="button"
        className="mvp-who"
        disabled={preview}
        aria-label={`${person.name}: ${sub}. Show on the map`}
        onClick={onOpen}
      >
        <Avatar person={person} color={color} />
        <span className="mvp-txt">
          <b>{person.name}</b>
          <small>{sub}</small>
        </span>
      </button>
      {tl}
    </li>
  );
}

/** Presence: how many are home, a face each (home glows, away is dimmed), the room they are in, their last 24 hours as a bar and a feed of arrivals and departures. A tap opens the map on that person. */
export default function PresenceCard({ card }: CardProps) {
  const { home, preview } = useMobile();
  const prefs = usePresence((s) => s.people);
  const now = useNowTick();
  const ids = useMemo(() => cardEntities(card, home), [card, home]);
  const compact = cardOption(card, 'variant') === 'compact';
  const wantTimeline = !compact && cardOption(card, 'timeline') === true;
  const wantFeed = !compact && cardOption(card, 'feed') === true;
  const where = useWhere(ids);
  const history = usePresenceHistory(ids, (wantTimeline || wantFeed) && ids.length > 0);

  const people = useMemo(
    () => presenceNow(home.states, ids, (e, n) => letterOf(n, prefsOf({ people: prefs }, e))),
    [home.states, ids, prefs],
  );
  const colors = (p: PresencePerson) => colorOf(p.entity, prefsOf({ people: prefs }, p.entity));
  const events = useMemo(
    () =>
      presenceEvents(
        history.changes,
        Object.fromEntries(people.map((p) => [p.entity, p.name])),
        FEED_LIMIT,
      ),
    [history.changes, people],
  );
  if (!ids.length) return <Empty>No people found. Pick the people to show in this card.</Empty>;

  const count = headcount(people);
  const open = (p: PresencePerson) => () => {
    if (!preview) openMapAt(p);
  };
  const roomOf = (p: PresencePerson) => where.find((w) => w.entity === p.entity)?.roomName;
  const grouped = groupByRoom(people, where);
  const timelineOf = (p: PresencePerson): ReactNode => {
    if (!wantTimeline) return null;
    if (history.status === 'loading') return <TimelineWait />;
    return history.status === 'ready' ? (
      <Timeline person={p} changes={history.changes[p.entity] ?? []} now={now} color={colors(p)} />
    ) : null;
  };

  return (
    <div className="mvp" data-variant={compact ? 'compact' : 'full'}>
      <div className="mvp-top">
        <p className="mvp-count">
          <span className="mv-sr">{headline(count)}</span>
          <b aria-hidden>
            <Tween value={count.home} format={round} intro />
          </b>
          <span aria-hidden>of {count.total} home</span>
        </p>
        {!compact && (
          <div className="mvp-faces" aria-hidden>
            {people.map((p) => (
              <Avatar key={p.entity} person={p} color={colors(p)} size={40} />
            ))}
          </div>
        )}
      </div>
      {compact ? (
        <ul className="mvp-chips">
          {people.map((p) => (
            <li key={p.entity} data-place={p.place}>
              <button
                type="button"
                className="mvp-who"
                disabled={preview}
                aria-label={`${p.name}: ${p.label}. Show on the map`}
                onClick={open(p)}
              >
                <Avatar person={p} color={colors(p)} size={52} />
                <span className="mvp-txt">
                  <b>{p.name}</b>
                  <small>{p.place === 'home' && roomOf(p) ? roomOf(p) : p.label}</small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        sectionsOf(grouped, cardOption(card, 'byRoom') === true).map((s) => (
          <section key={s.key} className="mvp-sec" aria-label={s.title}>
            <h3 className="mvp-h" data-room={s.room ? '1' : undefined}>
              {s.title}
              <span>{s.people.length}</span>
            </h3>
            <ul className="mvp-list">
              {s.people.map((p) => (
                <Row
                  key={p.entity}
                  person={p}
                  color={colors(p)}
                  room={s.room ? undefined : p.place === 'home' ? roomOf(p) : undefined}
                  now={now}
                  onOpen={open(p)}
                  tl={timelineOf(p)}
                />
              ))}
            </ul>
          </section>
        ))
      )}
      {wantTimeline && history.status === 'error' && (
        <p className="mv-empty">The 24 hour timeline is not available right now.</p>
      )}
      {wantFeed && history.status === 'ready' && (
        <Reveal index={2}>
          <Feed events={events} now={now} />
          {events[0] && (
            <p className="mv-sr" aria-live="polite">
              {events[0].text}
            </p>
          )}
        </Reveal>
      )}
    </div>
  );
}
