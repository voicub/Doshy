"use client";
import { useCallback, useEffect, useState } from "react";
import { ApiError } from "@/lib/dbApi";
import { errorMessage } from "@/core/utils/guards.utils";
import { fetchMobile } from "@/lib/mobileApi";
import type { MobileDashboard } from "@/lib/mobile";

const REFETCH_MS = 15_000;

export type Loaded =
  | { status: "loading" }
  | { status: "missing" }
  /** the server could not be asked; `dashboard` is the last copy, when there is one */
  | { status: "error"; message: string; dashboard: MobileDashboard | null }
  | { status: "ready"; dashboard: MobileDashboard };

/**
 * Dashboard `id` from the server, read again every 15 seconds while the page is visible (and when it comes back to the front), so a change made in the
 * configurator or on another phone shows up by itself. A failed read keeps the last copy on screen.
 */
export function useMobileDashboard(id: number): { loaded: Loaded; reload: () => void } {
  const [loaded, setLoaded] = useState<Loaded>({ status: "loading" });
  const [n, setN] = useState(0);
  const reload = useCallback(() => setN((v) => v + 1), []);

  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = async () => {
      try {
        const dashboard = await fetchMobile(id);
        // the same revision gives the same dashboard: keep the object so nothing redraws
        if (live) setLoaded((was) => (was.status === "ready" && was.dashboard.rev === dashboard.rev && was.dashboard.updatedAt === dashboard.updatedAt ? was : { status: "ready", dashboard }));
      } catch (e) {
        if (!live) return;
        if (e instanceof ApiError && e.status === 404) setLoaded({ status: "missing" });
        else setLoaded((was) => ({ status: "error", message: errorMessage(e), dashboard: was.status === "ready" ? was.dashboard : was.status === "error" ? was.dashboard : null }));
      }
      if (live && !document.hidden) timer = setTimeout(() => void read(), REFETCH_MS);
    };
    const onVisible = () => {
      clearTimeout(timer);
      if (!document.hidden) void read();
    };
    document.addEventListener("visibilitychange", onVisible);
    void read();
    return () => {
      live = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [id, n]);

  return { loaded, reload };
}
