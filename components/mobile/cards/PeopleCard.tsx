"use client";
import { cardEntities, initials, isGone, isHome, nameOf, peopleWords } from "@/lib/mobileView";
import { useMobile, type CardProps } from "../mobileCtx";
import { Empty, Tile, Tiles } from "../Tile";

/** Who is home and who is away, in words; a tap opens the map. */
export default function PeopleCard({ card }: CardProps) {
  const { home, go } = useMobile();
  const ids = cardEntities(card, home);
  if (!ids.length) return <Empty>No people found.</Empty>;
  return (
    <Tiles>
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
