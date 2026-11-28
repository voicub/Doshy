"use client";
import { ArrowDownIcon, ArrowUpIcon, StopIcon } from "@phosphor-icons/react";
import DeviceGlyph from "@/components/ui/DeviceGlyph";
import { cardEntities, coverCan, isGone, isLit, nameOf, stateWords } from "@/lib/mobileView";
import { coverDo } from "../mobileActions";
import { useMobile, type CardProps } from "../mobileCtx";
import { Empty } from "../Tile";

/** Blinds, curtains and garage doors: open, stop, close. A button the cover does not have is left out. */
export default function CoversCard({ card }: CardProps) {
  const { home, preview, openDevice } = useMobile();
  const ids = cardEntities(card, home);
  if (!ids.length) return <Empty>No blinds or doors found.</Empty>;
  return (
    <div className="mv-tiles" data-n="1">
      {ids.map((id) => {
        const st = home.states[id];
        const name = nameOf(id, home.states);
        const gone = isGone(st);
        const can = coverCan(st);
        return (
          <div key={id} className="mv-tile mv-cover" data-on={isLit(st) ? "1" : undefined} data-gone={gone ? "1" : undefined}>
            <button type="button" className="mv-main" disabled={preview || gone} aria-label={`${name}, ${stateWords(st)}. Open details`} onClick={() => openDevice(id)}>
              <span className="mv-ico" aria-hidden><DeviceGlyph entity={id} size={22} /></span>
              <span className="mv-txt"><b>{name}</b><small>{stateWords(st)}</small></span>
            </button>
            {typeof st?.attributes.current_position === "number" && !gone && (
              <div className="mv-prog" data-moving={st.state === "opening" || st.state === "closing" ? "1" : undefined} role="img" aria-label={`${Math.round(st.attributes.current_position)}% open`}>
                <i style={{ width: `${st.attributes.current_position}%` }} />
              </div>
            )}
            {!gone && (
              <div className="mv-btns" role="group" aria-label={`Move ${name}`}>
                {can.open && <button type="button" className="mv-btn" aria-label={`Open ${name}`} disabled={preview} onClick={() => coverDo(id, "open_cover")}><ArrowUpIcon size={18} weight="bold" /></button>}
                {can.stop && <button type="button" className="mv-btn" aria-label={`Stop ${name}`} disabled={preview} onClick={() => coverDo(id, "stop_cover")}><StopIcon size={18} weight="fill" /></button>}
                {can.close && <button type="button" className="mv-btn" aria-label={`Close ${name}`} disabled={preview} onClick={() => coverDo(id, "close_cover")}><ArrowDownIcon size={18} weight="bold" /></button>}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
