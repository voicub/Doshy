"use client";
import DeviceGlyph from "@/components/ui/DeviceGlyph";
import { cardOption } from "@/lib/mobileCards";
import { actionOf, cardEntities, isGone, isLit, nameOf, stateWords } from "@/lib/mobileView";
import { useMobile, type CardProps } from "@/components/mobile/mobileCtx";
import { tapFor } from "@/components/mobile/tapFor";
import { Empty, Tile, Tiles } from "@/components/mobile/Tile";

/** Any devices you pick: each tile does the right thing for what it is (switch, open or close, run, or just show). */
export default function EntitiesCard({ card }: CardProps) {
  const { home, openDevice } = useMobile();
  const ids = cardEntities(card, home);
  if (!ids.length) return <Empty>Pick the devices to show in this card.</Empty>;
  return (
    <Tiles list={cardOption(card, "layout") === "list"}>
      {ids.map((id) => {
        const st = home.states[id];
        const tap = tapFor(id, st, openDevice);
        return <Tile key={id} icon={<DeviceGlyph entity={id} size={22} />} name={nameOf(id, home.states)} sub={stateWords(st)} on={isLit(st)} gone={isGone(st)} label={tap.label} onTap={tap.run} onDetails={actionOf(id) === "none" ? undefined : () => openDevice(id)} />;
      })}
    </Tiles>
  );
}
