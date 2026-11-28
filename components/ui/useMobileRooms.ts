"use client";
import { useEffect, useMemo, useState } from "react";
import { useActivePlan } from "@/lib/activePlan";
import { fetchPlan } from "@/lib/dbApi";
import { useAreas } from "@/lib/haAreas";
import { asPlan } from "@/lib/planThumb";
import { useStore } from "@/lib/store";

export type RoomChoice = { id: string; name: string };

/**
 * The rooms a card may list: the linked plan's rooms, else Home Assistant's areas. The plan on screen is read from the store (it may have edits the server
 * has not got yet); another plan is fetched once.
 */
export function useMobileRooms(planId: number | null): { rooms: RoomChoice[]; from: "plan" | "areas"; loading: boolean } {
  const activeId = useActivePlan((s) => s.id);
  const planRooms = useStore((s) => s.plan.rooms);
  const { areas, loaded, load } = useAreas();
  const [fetched, setFetched] = useState<{ planId: number; rooms: RoomChoice[] } | null>(null);
  const wantsFetch = planId !== null && planId !== activeId;

  useEffect(() => void load(), [load]);
  useEffect(() => {
    if (!wantsFetch) return;
    let live = true;
    void fetchPlan(planId)
      .then((reply) => {
        const plan = "plan" in reply && reply.plan !== null ? asPlan(reply.plan) : null;
        if (live) setFetched({ planId, rooms: (plan?.rooms ?? []).map((r) => ({ id: r.id, name: r.name })) });
      })
      .catch(() => live && setFetched({ planId, rooms: [] })); // a plan that cannot be read just offers no rooms
    return () => void (live = false);
  }, [planId, wantsFetch]);

  return useMemo(() => {
    if (planId === null) return { rooms: areas.map((a) => ({ id: a.id, name: a.name })), from: "areas" as const, loading: !loaded };
    if (!wantsFetch) return { rooms: planRooms.map((r) => ({ id: r.id, name: r.name })), from: "plan" as const, loading: false };
    return { rooms: fetched?.planId === planId ? fetched.rooms : [], from: "plan" as const, loading: fetched?.planId !== planId };
  }, [planId, wantsFetch, areas, loaded, planRooms, fetched]);
}
