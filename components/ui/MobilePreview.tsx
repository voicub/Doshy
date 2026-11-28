"use client";
import dynamic from "next/dynamic";
import type { MobileDashboard } from "@/lib/mobile";
import { PlanGlyph } from "./planUi";

// The same grid the phone shows, so the preview cannot drift from the real thing. Loaded here, not at the top, so the list view never downloads it.
const MobileGrid = dynamic(() => import("../mobile/MobileGrid"), { ssr: false, loading: () => <p className="hint mc-loading" role="status">Loading the preview...</p> });

/** The draft in a phone-sized frame. Nothing in it can write to Home Assistant (`preview`); tapping a card selects it for editing. */
export default function MobilePreview({ dashboard, onCardTap }: { dashboard: MobileDashboard; onCardTap: (cardId: string) => void }) {
  return (
    <div className="mc-phone">
      <div className="mc-screen">
        <div className="mc-phone-head"><PlanGlyph icon={dashboard.icon} color="" size={16} /><b>{dashboard.name}</b></div>
        <div className="mc-phone-body">
          <MobileGrid dashboard={dashboard} preview onCardTap={onCardTap} />
        </div>
      </div>
      <p className="hint mc-phone-note">Live preview. Tap a card to edit it. Nothing here switches anything on.</p>
    </div>
  );
}
