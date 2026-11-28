"use client";
import { MinusIcon, PlusIcon } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import DeviceGlyph from "@/components/ui/DeviceGlyph";
import type { HAState } from "@/lib/ha";
import { snapTarget } from "@/lib/climate";
import { cardEntities, isGone, readingText, shortNumber, stateWords } from "@/lib/mobileView";
import { sendTarget } from "../mobileActions";
import { useMobile, type CardProps } from "../mobileCtx";
import { Empty } from "../Tile";

const SEND_MS = 700;

const ACTION_WORDS: Record<string, string> = { heating: "Heating", cooling: "Cooling", idle: "Idle", off: "Off", drying: "Drying", fan: "Fan" };

/** One thermostat: what it measures, the target with - and +. Presses add up; one request goes out when they stop. */
function Thermostat({ id, st }: { id: string; st: HAState | undefined }) {
  const { preview, openDevice } = useMobile();
  const [draft, setDraft] = useState<number | null>(null);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const a = st?.attributes;
  const name = st?.attributes.friendly_name ?? id;
  const gone = isGone(st);
  const target = draft ?? a?.temperature;
  const step = a?.target_temp_step ?? 0.5;
  const unit = a?.temperature_unit ?? "°C";
  const press = (by: number) => {
    if (preview || typeof target !== "number") return;
    const next = snapTarget(target + by, step, a?.min_temp ?? 7, a?.max_temp ?? 35);
    setDraft(next);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void sendTarget(id, next).then(() => setDraft(null)), SEND_MS);
  };
  const action = a?.hvac_action ? ACTION_WORDS[a.hvac_action] ?? a.hvac_action : st?.state === "off" ? "Off" : "";
  return (
    <div className="mv-tile mv-clim" data-gone={gone ? "1" : undefined} data-on={st?.state !== "off" && !gone ? "1" : undefined}>
      <button type="button" className="mv-main" disabled={preview || gone} aria-label={`${name}, ${gone ? stateWords(st) : `${readingText(st) ?? "no reading"}, ${action || st?.state}`}. Open details`} onClick={() => openDevice(id)}>
        <span className="mv-ico" aria-hidden><DeviceGlyph entity={id} size={22} /></span>
        <span className="mv-txt"><b>{name}</b><small>{gone ? stateWords(st) : `${readingText(st) ?? "no reading"}${action ? ` · ${action}` : ""}`}</small></span>
      </button>
      {!gone && typeof target === "number" && (
        <div className="mv-step" role="group" aria-label={`Target temperature of ${name}`}>
          <button type="button" className="mv-btn" aria-label="Lower the target" disabled={preview} onClick={() => press(-step)}><MinusIcon size={18} weight="bold" /></button>
          <output className="mv-target" aria-live="polite">{shortNumber(target)}{unit.startsWith("°") ? unit : ` ${unit}`}</output>
          <button type="button" className="mv-btn" aria-label="Raise the target" disabled={preview} onClick={() => press(step)}><PlusIcon size={18} weight="bold" /></button>
        </div>
      )}
    </div>
  );
}

/** Thermostats: now and target. Opens the full thermostat (modes, presets) from the name. */
export default function ClimateCard({ card }: CardProps) {
  const { home } = useMobile();
  const ids = cardEntities(card, home);
  if (!ids.length) return <Empty>No thermostat found.</Empty>;
  return <div className="mv-tiles" data-n="1">{ids.map((id) => <Thermostat key={id} id={id} st={home.states[id]} />)}</div>;
}
