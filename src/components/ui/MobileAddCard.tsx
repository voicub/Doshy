"use client";
import { MOBILE_CARDS } from "@/lib/mobileCards";
import { cardGroups } from "@/lib/mobileConfigChoices";
import type { MobileCardKind } from "@/lib/mobile";
import MobileKindArt from "./MobileKindArt";
import MonoLabel from "@/core/components/ui/mono-label";
import { cardIcon } from "./mobileCardIcons";

const GROUPS = cardGroups();

/** The kinds of card as a gallery: a small picture of each, its name and one plain sentence. Picking one adds it at the end of the open tab with sensible defaults. */
export default function MobileAddCard({ onPick }: { onPick: (kind: MobileCardKind) => void }) {
  return (
    <div className="mc-gallery">
      {GROUPS.map((g) => (
        <section key={g.title} aria-label={g.title}>
          <MonoLabel>{g.title}</MonoLabel>
          <ul className="mc-kinds" aria-label={`${g.title}: kinds of card`}>
            {g.kinds.map((kind) => {
              const spec = MOBILE_CARDS[kind];
              const Glyph = cardIcon(spec.icon);
              return (
                <li key={kind}>
                  <button type="button" className="mc-kind" onClick={() => onPick(kind)}>
                    <MobileKindArt kind={kind} />
                    <span className="mc-kind-text"><b><Glyph size={14} aria-hidden />{spec.label}</b><small>{spec.hint}</small></span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
