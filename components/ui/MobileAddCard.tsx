"use client";
import { MOBILE_CARDS, MOBILE_KINDS } from "@/lib/mobileCards";
import type { MobileCardKind } from "@/lib/mobile";
import { cardIcon } from "./mobileCardIcons";

/** The kinds of card, each with one plain sentence about what it does. Picking one adds it at the end with sensible defaults. */
export default function MobileAddCard({ onPick }: { onPick: (kind: MobileCardKind) => void }) {
  return (
    <ul className="mc-kinds" aria-label="Kinds of card">
      {MOBILE_KINDS.map((kind) => {
        const spec = MOBILE_CARDS[kind];
        const Glyph = cardIcon(spec.icon);
        return (
          <li key={kind}>
            <button type="button" className="mc-kind" onClick={() => onPick(kind)}>
              <span className="mc-glyph"><Glyph size={22} aria-hidden /></span>
              <span className="mc-card-text"><b>{spec.label}</b><small>{spec.hint}</small></span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
