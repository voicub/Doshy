"use client";
import { useEffect, useMemo, useState } from "react";
import { useAreas } from "@/lib/haAreas";
import { cardSpan, type MobileAccent, type MobileDashboard, type MobileDensity } from "@/lib/mobile";
import { dashboardEntities } from "@/lib/mobileTable";
import type { Home } from "@/lib/mobileView";
import { useStore } from "@/lib/store";
import CardBody from "./CardBody";
import CardFrame from "./CardFrame";
import MobileTable from "./MobileTable";
import { MobileContext, type MobileCtx } from "./mobileCtx";
import { goTo, openDeviceCard } from "./mobileNav";
import { useLinkedPlan } from "./useLinkedPlan";
import { useMotion } from "./useMotion";
import { Empty } from "./Tile";
import "./mobile.css";
import "./mobileLook.css";

export type GridDashboard = Pick<MobileDashboard, "columns" | "planId" | "haConnection" | "cards"> & { accent?: MobileAccent; density?: MobileDensity; view?: MobileDashboard["view"] };

type Props = {
  dashboard: GridDashboard;
  /** The configurator's preview: live to look at, but nothing is sent, nothing opens, and a tap on a card calls `onCardTap`. Its width is the width of its container, not of the screen. */
  preview?: boolean;
  onCardTap?: (cardId: string) => void;
};

const noop = () => undefined;

/** The Cards | Table switch of a dashboard whose view is "both". */
function Switch({ table, onChange }: { table: boolean; onChange: (table: boolean) => void }) {
  return (
    <div className="mv-switch" role="group" aria-label="Show as">
      <button type="button" aria-pressed={!table} onClick={() => onChange(false)}>Cards</button>
      <button type="button" aria-pressed={table} onClick={() => onChange(true)}>Table</button>
    </div>
  );
}

/**
 * The cards of a mobile dashboard on a CSS grid, or all its devices as one table (`view`): the viewer page (`/m/<id>`) and the configurator's phone preview draw the
 * same thing. Live states come from the shared store, which the page polls.
 */
export default function MobileGrid({ dashboard, preview = false, onCardTap }: Props) {
  const states = useStore((s) => s.states);
  const areas = useAreas((s) => s.areas);
  const entityArea = useAreas((s) => s.entityArea);
  const plan = useLinkedPlan(dashboard.planId);
  const motion = useMotion();
  const view = dashboard.view ?? "cards";
  const [table, setTable] = useState(view === "table");
  useEffect(() => setTable(view === "table"), [view]);
  useEffect(() => void useAreas.getState().load(), []);

  const home = useMemo<Home>(() => ({ states, plan, areas, entityArea }), [states, plan, areas, entityArea]);
  const { planId, columns, cards } = dashboard;
  const ctx = useMemo<MobileCtx>(
    () => ({ preview, home, planId, openDevice: preview ? noop : openDeviceCard, go: preview ? noop : (token) => goTo(token, planId, plan) }),
    [preview, home, planId, plan],
  );
  // which devices the table lists changes with the cards, plan and device list, not with each state poll
  const deviceCount = Object.keys(states).length;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const tableIds = useMemo(() => (table ? dashboardEntities(cards, home) : []), [table, cards, plan, areas, entityArea, deviceCount]);
  const showTable = view === "table" || (view === "both" && table);

  return (
    <MobileContext value={ctx}>
      <div className="mv" data-accent={dashboard.accent || undefined} data-density={dashboard.density ?? "comfortable"} data-preview={preview ? "1" : undefined} data-motion={motion ? "1" : undefined}>
        {view === "both" && <Switch table={table} onChange={setTable} />}
        {showTable ? (
          <div className="mv-page-table">
            {tableIds.length ? <MobileTable ids={tableIds} init={{ colState: true, colRoom: true, colChanged: false, valueOnly: false, sort: "name", compact: dashboard.density === "compact", group: true }} /> : <Empty>No devices on this dashboard yet.</Empty>}
          </div>
        ) : cards.length === 0 ? (
          <Empty>No cards yet.</Empty>
        ) : (
          <div className="mv-grid" data-cols={columns}>
            {cards.map((card) => (
              <CardFrame key={card.id} card={card} span={cardSpan(card, columns)} preview={preview} onTap={onCardTap}>
                <CardBody card={card} />
              </CardFrame>
            ))}
          </div>
        )}
      </div>
    </MobileContext>
  );
}
