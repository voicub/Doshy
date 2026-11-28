"use client";
import { useMemo } from "react";
import DeviceGlyph from "@/components/ui/DeviceGlyph";
import Sparkline, { useSeries } from "@/components/ui/Sparkline";
import { cardOption } from "@/lib/mobileCards";
import { cardEntities, domainOf, isGone, isLit, nameOf, shortNumber, stateWords } from "@/lib/mobileView";
import { useMobile, type CardProps } from "../mobileCtx";
import { Empty, Tile, Tiles } from "../Tile";

const TREND_HOURS = 6;

/** Readings: the value in words and units, a tiny trend for numbers. A tap opens the device card (bigger trend, details). */
export default function SensorsCard({ card }: CardProps) {
  const { home, preview, openDevice } = useMobile();
  const ids = cardEntities(card, home);
  const numeric = useMemo(() => ids.filter((id) => domainOf(id) === "sensor" && shortNumber(home.states[id]?.state) !== null), [ids, home.states]);
  const trends = useSeries(preview || cardOption(card, "trend") !== true ? [] : numeric, TREND_HOURS);
  if (!ids.length) return <Empty>Pick the sensors to show in this card.</Empty>;
  return (
    <Tiles>
      {ids.map((id) => {
        const st = home.states[id];
        const name = nameOf(id, home.states);
        return (
          <Tile key={id} icon={<DeviceGlyph entity={id} size={22} />} name={name} value={stateWords(st)} on={domainOf(id) === "binary_sensor" ? isLit(st) : undefined} gone={isGone(st)} label={`${name}: ${stateWords(st)}. Open details`} onTap={() => openDevice(id)}>
            {trends[id] && <Sparkline line={trends[id]} width={96} height={22} className="mv-spark" />}
          </Tile>
        );
      })}
    </Tiles>
  );
}
