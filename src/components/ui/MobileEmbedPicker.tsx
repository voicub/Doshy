"use client";
import { useEffect, useId, useState } from "react";
import type { MobileCard, MobileDashboard, MobileSummary } from "@/lib/mobile";
import { fetchMobile } from "@/lib/mobileApi";
import { canEmbed, embedIdsOf, embedOf } from "@/lib/mobileTabs";
import MonoLabel from "@/core/components/ui/mono-label";

/** The other dashboards, read once each so the picker can tell which choices would loop or go too deep (`canEmbed`). null while loading, undefined = could not be read. */
function useOthers(ids: readonly number[]): ReadonlyMap<number, MobileDashboard | undefined> | null {
  const [map, setMap] = useState<ReadonlyMap<number, MobileDashboard | undefined> | null>(null);
  const key = ids.join(",");
  useEffect(() => {
    let live = true;
    const want = key ? key.split(",").map(Number) : [];
    void Promise.all(want.map((id) => fetchMobile(id).then((d): [number, MobileDashboard | undefined] => [id, d], (): [number, undefined] => [id, undefined]))).then((rows) => live && setMap(new Map(rows)));
    return () => { live = false; };
  }, [key]);
  return map;
}

/**
 * An Embed card's choices: which other dashboard to show here and which of its tabs. A dashboard that already shows this one (so they would show each other) or that
 * would go too deep is listed but cannot be picked, with the reason.
 */
export default function MobileEmbedPicker({ card, selfId, others, onChange }: { card: MobileCard; selfId: number; others: readonly MobileSummary[]; onChange: (options: Record<string, string | number>) => void }) {
  const dashId = useId();
  const tabId = useId();
  const list = others.filter((d) => d.id !== selfId);
  const loaded = useOthers(list.map((d) => d.id));
  const chosen = embedOf(card);
  const embeds = (id: number): number[] => { const d = loaded?.get(id); return d ? embedIdsOf(d) : []; };
  const target = chosen ? loaded?.get(chosen.id) : undefined;
  const set = (dashboard: number, tab: string) => onChange({ ...card.options, dashboard, tab });
  return (
    <div className="mc-settings">
      <div className="field">
        <label htmlFor={dashId}><MonoLabel>Dashboard to show</MonoLabel></label>
        <select id={dashId} value={chosen?.id ?? 0} disabled={!loaded} onChange={(e) => set(Number(e.target.value), "")}>
          <option value={0}>{loaded ? "Pick a dashboard" : "Loading..."}</option>
          {list.map((d) => {
            const ok = loaded ? canEmbed(selfId, d.id, embeds) : false;
            return <option key={d.id} value={d.id} disabled={!ok && d.id !== chosen?.id}>{ok || d.id === chosen?.id ? d.name : `${d.name} (would loop or go too deep)`}</option>;
          })}
        </select>
        {list.length === 0 && <small className="field-note">There is no other mobile dashboard yet. Make one first, then show it here.</small>}
        {chosen && loaded && !loaded.get(chosen.id) && <small className="field-note warn">That dashboard is gone. The card shows a placeholder until you pick another.</small>}
      </div>
      {target && (
        <div className="field">
          <label htmlFor={tabId}><MonoLabel>Which tab</MonoLabel></label>
          <select id={tabId} value={chosen?.tab ?? ""} onChange={(e) => set(chosen?.id ?? 0, e.target.value)}>
            <option value="">All its tabs</option>
            {target.tabs.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </div>
      )}
    </div>
  );
}
