'use client';
import { useMemo } from 'react';
import { cardOption } from '@/features/mobile/domain/mobile-cards.utils';
import {
  presenceNow,
  sinceWords,
  type PresencePerson,
} from '@/features/mobile/domain/mobile-presence.utils';
import { colorOf, letterOf, prefsOf } from '@/features/presence/domain/presence-settings.model';
import { usePresence } from '@/features/presence/application/presence.store';
import {
  cardEntities,
  initials,
  isGone,
  isHome,
  nameOf,
  peopleWords,
} from '@/features/mobile/domain/mobile-view.utils';
import { openMapAt } from '@/features/mobile/application/mobile-nav.utils';
import { useMobile, type CardProps } from '@/features/mobile/presentation/mobile-card.context';
import { useNowTick } from '@/features/mobile/application/use-now-tick';
import { Empty, Tile, Tiles } from '@/features/mobile/presentation/tile';
import { Avatar } from './presence-parts';
import './mobile-presence.css';

/** Faces: a round avatar per person on their colour (home glows, away is dimmed, a phone position adds a ring), their name and where they are. A tap opens the map on them. */
function Faces({ ids }: { ids: string[] }) {
  const { home, preview } = useMobile();
  const prefs = usePresence((s) => s.people);
  const now = useNowTick();
  const people = useMemo(
    () => presenceNow(home.states, ids, (e, n) => letterOf(n, prefsOf({ people: prefs }, e))),
    [home.states, ids, prefs],
  );
  const say = (p: PresencePerson) => sinceWords(p, now) || p.label;
  return (
    <ul className="mvp-chips">
      {people.map((p) => (
        <li key={p.entity} data-place={p.place}>
          <button
            type="button"
            className="mvp-who"
            disabled={preview}
            aria-label={`${p.name}: ${say(p)}. Show on the map`}
            onClick={() => openMapAt(p)}
          >
            <Avatar
              person={p}
              color={colorOf(p.entity, prefsOf({ people: prefs }, p.entity))}
              size={52}
            />
            <span className="mvp-txt">
              <b>{p.name}</b>
              <small>{p.label}</small>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Who is home and who is away: faces, or a list in words; a tap opens the map. */
export default function PeopleCard({ card }: CardProps) {
  const { home, go } = useMobile();
  const ids = cardEntities(card, home);
  if (!ids.length) return <Empty>No people found.</Empty>;
  if (cardOption(card, 'variant') !== 'list') return <Faces ids={ids} />;
  return (
    <Tiles list>
      {ids.map((id) => {
        const st = home.states[id];
        const name = nameOf(id, home.states);
        const words = st ? peopleWords(st) : 'Not found';
        return (
          <Tile
            key={id}
            icon={<span className="mv-avatar">{initials(name)}</span>}
            name={name}
            sub={words}
            on={isHome(st)}
            gone={isGone(st)}
            label={`${name}: ${words}. Show on the map`}
            onTap={() => go('map')}
          />
        );
      })}
    </Tiles>
  );
}
