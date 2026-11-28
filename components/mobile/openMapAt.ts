"use client";
import { select, useMapUi } from "@/components/ui/mapUi";
import type { PresencePerson } from "@/lib/mobilePresence";

const WAIT_MS = 10_000;
const DEFAULT_RADIUS_M = 150;

/** Opens the Map screen on a person: selected in its side panel and centred on their phone's position (when they have one). The map fits "everything" the first time it
 *  has data, so the flight waits for that (otherwise it would be undone). */
export function openMapAt(p: Pick<PresencePerson, "entity" | "gps">): void {
  const fly = p.gps ? { latitude: p.gps.latitude, longitude: p.gps.longitude, radius: p.gps.accuracy ?? DEFAULT_RADIUS_M } : undefined;
  const go = () => select({ kind: "person", id: p.entity }, fly);
  useMapUi.getState().show();
  if (useMapUi.getState().ready) return go();
  const off = useMapUi.subscribe((s) => { if (s.ready) { off(); clearTimeout(t); go(); } });
  const t = setTimeout(off, WAIT_MS);
}
