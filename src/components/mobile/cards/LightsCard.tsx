"use client";
import DeviceGlyph from "@/components/ui/DeviceGlyph";
import { cardOption } from "@/lib/mobileCards";
import { brightnessPct, canDim, cardEntities, isGone, nameOf, stateWords } from "@/lib/mobileView";
import { setBrightness, toggle } from "@/components/mobile/mobileActions";
import { useMobile, type CardProps } from "@/components/mobile/mobileCtx";
import { Empty, Slider, Tile, Tiles } from "@/components/mobile/Tile";

/** Lights: tap to switch, a slider to dim. A light that is off or cannot dim shows no slider. */
export default function LightsCard({ card }: CardProps) {
  const { home, openDevice } = useMobile();
  const ids = cardEntities(card, home);
  const slider = cardOption(card, "slider") === true;
  if (!ids.length) return <Empty>No lights found.</Empty>;
  return (
    <Tiles list={cardOption(card, "layout") === "list"}>
      {ids.map((id) => {
        const st = home.states[id];
        const name = nameOf(id, home.states);
        const on = st?.state === "on";
        return (
          <Tile key={id} icon={<DeviceGlyph entity={id} size={22} />} name={name} sub={stateWords(st)} on={on} gone={isGone(st)} label={`${name}, ${stateWords(st)}. Switch ${on ? "off" : "on"}`} onTap={() => toggle(id)} onDetails={() => openDevice(id)}>
            {slider && on && canDim(st) && <Slider value={brightnessPct(st)} label={`Brightness of ${name}`} onCommit={(v) => void setBrightness(id, v)} />}
          </Tile>
        );
      })}
    </Tiles>
  );
}
