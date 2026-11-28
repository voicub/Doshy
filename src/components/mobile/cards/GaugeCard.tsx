"use client";
import { cardOption } from "@/lib/mobileCards";
import { isZoneSet } from "@/core/utils/chart-colors.utils";
import { unitOf } from "@/lib/mobileHistoryData";
import { autoCard, cardEntities, isGone, nameOf, readNumber } from "@/lib/mobileView";
import Gauge, { type GaugeStyle } from "@/components/mobile/charts/Gauge";
import { useMobile, type CardProps } from "@/components/mobile/mobileCtx";
import { AutoNote, Empty } from "@/components/mobile/Tile";

const LOOKS: readonly GaugeStyle[] = ["arc", "ring", "bar"];

/** The Gauge card: one number on a dial between the lowest and highest value the owner set; zones colour low, fine and high. Tap opens the device. */
export default function GaugeCard({ card: own }: CardProps) {
  const { home, preview, openDevice } = useMobile();
  const { card, auto } = autoCard(own, home);
  const id = cardEntities(card, home)[0];
  if (!id) return <Empty>Pick the sensor to show on the dial.</Empty>;
  const st = home.states[id];
  const min = Number(cardOption(card, "min"));
  const max = Number(cardOption(card, "max"));
  const lo = Number(cardOption(card, "lo"));
  const hi = Number(cardOption(card, "hi"));
  const zones = cardOption(card, "zones");
  const look = LOOKS.find((l) => l === cardOption(card, "style")) ?? "arc";
  const name = nameOf(id, home.states);
  return (
    <>
      <button type="button" className="mvgauge-hit" disabled={preview} aria-label={`${name}. Open details`} onClick={() => openDevice(id)}>
        <Gauge value={isGone(st) ? null : readNumber(st)} min={min} max={max} unit={unitOf(st)} name={name} look={look} zones={isZoneSet(zones) ? zones : "none"} lo={Math.min(lo, hi)} hi={Math.max(lo, hi)} showName={!card.title} />
      </button>
      {auto && <AutoNote />}
    </>
  );
}
