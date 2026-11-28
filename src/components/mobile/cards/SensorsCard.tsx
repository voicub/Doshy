"use client";
import { ArrowDownRightIcon, ArrowRightIcon, ArrowUpRightIcon } from "@phosphor-icons/react";
import { useMemo } from "react";
import DeviceGlyph from "@/components/ui/DeviceGlyph";
import { fraction, trendOf } from "@/lib/charts";
import { cardOption } from "@/lib/mobileCards";
import { unitOf } from "@/lib/mobileHistoryData";
import { autoCard, cardEntities, domainOf, isGone, isLit, nameOf, readNumber, shortNumber, stateWords } from "@/lib/mobileView";
import Ring from "@/components/mobile/charts/Ring";
import Sparkline from "@/components/mobile/charts/Sparkline";
import { useMobile, type CardProps } from "@/components/mobile/mobileCtx";
import { AutoNote, Empty, Tile, Tiles } from "@/components/mobile/Tile";
import { useHistorySeries } from "@/components/mobile/useHistorySeries";

const MAX_TRENDS = 24;
const ARROW = { up: ArrowUpRightIcon, down: ArrowDownRightIcon, flat: ArrowRightIcon } as const;
const WORDS = { up: "rising", down: "falling", flat: "steady" } as const;
type Line = { t: number[]; v: number[] };

/** The small arrow and sparkline under a reading: where it has been going over the last hours. */
function Trend({ line }: { line: Line }) {
  const dir = trendOf(line.v);
  const Arrow = ARROW[dir];
  return (
    <div className="mvt-trend">
      <span className="mvt-arrow" data-dir={dir} role="img" aria-label={WORDS[dir]}><Arrow size={14} weight="bold" /></span>
      <Sparkline t={line.t} v={line.v} height={22} />
    </div>
  );
}

/** Readings: the value in words and units, and for numbers a trend arrow and a small sparkline of the last 6 hours (variants: tiles, rings, list). A tap opens the device card. */
export default function SensorsCard({ card: own }: CardProps) {
  const { home, openDevice } = useMobile();
  const { card, auto } = autoCard(own, home);
  const ids = cardEntities(card, home);
  const numeric = useMemo(() => ids.filter((id) => domainOf(id) === "sensor" && shortNumber(home.states[id]?.state) !== null).slice(0, MAX_TRENDS), [ids, home.states]);
  const want = cardOption(card, "trend") === true;
  const { history } = useHistorySeries(numeric, "6h", want || cardOption(card, "variant") === "rings");
  const lines = useMemo(() => Object.fromEntries((history?.series ?? []).filter((s) => s.v.length > 1 && !s.binary).map((s) => [s.id, { t: s.t, v: s.v }])) as Record<string, Line>, [history]);
  if (!ids.length) return <Empty>Pick the sensors to show in this card.</Empty>;

  if (cardOption(card, "variant") === "rings") {
    return (
      <>
        <div className="mvt-rings">
          {ids.map((id) => {
            const st = home.states[id];
            const name = nameOf(id, home.states);
            const n = readNumber(st);
            const line = lines[id];
            const unit = unitOf(st);
            const lo = unit === "%" ? 0 : line ? Math.min(...line.v) : 0;
            const hi = unit === "%" ? 100 : line ? Math.max(...line.v) : 1;
            return (
              <button key={id} type="button" className="mvt-ring" aria-label={`${name}: ${stateWords(st)}. Open details`} onClick={() => openDevice(id)}>
                <Ring frac={n === null || isGone(st) ? 0 : fraction(n, lo, hi)} color="var(--mv-a, var(--accent))" size={84} stroke={8}><span className="mvt-ring-v">{stateWords(st)}</span></Ring>
                <span className="mvt-ring-n">{name}</span>
              </button>
            );
          })}
        </div>
        {auto && <AutoNote />}
      </>
    );
  }

  return (
    <>
      <Tiles list={cardOption(card, "variant") === "list"}>
        {ids.map((id) => {
          const st = home.states[id];
          const name = nameOf(id, home.states);
          return (
            <Tile key={id} icon={<DeviceGlyph entity={id} size={22} />} name={name} value={stateWords(st)} on={domainOf(id) === "binary_sensor" ? isLit(st) : undefined} gone={isGone(st)} label={`${name}: ${stateWords(st)}. Open details`} onTap={() => openDevice(id)}>
              {want && lines[id] && <Trend line={lines[id]} />}
            </Tile>
          );
        })}
      </Tiles>
      {auto && <AutoNote />}
    </>
  );
}
