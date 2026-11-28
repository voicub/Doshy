"use client";
import { useMemo } from "react";
import { cardOption } from "@/lib/mobileCards";
import { presenceNow, sinceWords, type PresencePerson } from "@/lib/mobilePresence";
import { colorOf, letterOf, prefsOf } from "@/lib/presence";
import { usePresence } from "@/lib/presenceStore";
import { cardEntities, initials, isGone, isHome, nameOf, peopleWords } from "@/lib/mobileView";
import { openMapAt } from "@/components/mobile/openMapAt";
import { useMobile, type CardProps } from "@/components/mobile/mobileCtx";
import { useNowTick } from "@/components/mobile/useNowTick";
import { Empty, Tile, Tiles } from "@/components/mobile/Tile";
import { Avatar } from "./PresenceParts";
import "./mobilePresence.css";

/** Faces: a round avatar per person on their colour (home glows, away is dimmed, a phone position adds a ring), their name and where they are. A tap opens the map on them. */
function Faces({ ids }: { ids: string[] }) {
  const { home, preview } = useMobile();
  const prefs = usePresence((s) => s.people);
  const now = useNowTick();
  const people = useMemo(() => presenceNow(home.states, ids, (e, n) => letterOf(n, prefsOf({ people: prefs }, e))), [home.states, ids, prefs]);
  const say = (p: PresencePerson) => sinceWords(p, now) || p.label;
  return (
    <ul className="mvp-chips">
      {people.map((p) => (
        <li key={p.entity} data-place={p.place}>
          <button type="button" className="mvp-who" disabled={preview} aria-label={`${p.name}: ${say(p)}. Show on the map`} onClick={() => openMapAt(p)}>
            <Avatar person={p} color={colorOf(p.entity, prefsOf({ people: prefs }, p.entity))} size={52} />
            <span className="mvp-txt"><b>{p.name}</b><small>{p.label}</small></span>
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
  if (cardOption(card, "variant") !== "list") return <Faces ids={ids} />;
  return (
    <Tiles list>
      {ids.map((id) => {
        const st = home.states[id];
        const name = nameOf(id, home.states);
        const words = st ? peopleWords(st) : "Not found";
        return (
          <Tile key={id} icon={<span className="mv-avatar">{initials(name)}</span>} name={name} sub={words} on={isHome(st)} gone={isGone(st)} label={`${name}: ${words}. Show on the map`} onTap={() => go("map")} />
        );
      })}
    </Tiles>
  );
}
