"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useMapUi } from "@/components/ui/mapUi";
import { useMediaUi } from "@/components/ui/mediaUi";
import MapHost from "@/components/ui/MapHost";
import MobileConfigHost from "@/components/ui/MobileConfigHost";
import { useMobileConfigUi } from "@/components/ui/mobileConfigUi";
import SceneToast from "@/components/ui/SceneToast";
import { DeviceCardPanels } from "@/components/DashboardPanels";
import { ClimatePanel } from "@/components/lazyPanels";
import { useHaAreas, useHaPolling } from "@/components/useDashboardEffects";
import { useDeviceCards } from "@/components/useDeviceCards";
import { parseEmbed } from "@/lib/embed";
import { pinHome } from "@/lib/haHome";
import { dayPart, skyKey, weatherMood } from "@/lib/mobileView";
import { useStore } from "@/lib/store";
import { useMobileNote } from "./mobileActions";
import MobileGrid from "./MobileGrid";
import MobileHeader from "./MobileHeader";
import MobileHero from "./MobileHero";
import { useMotion } from "./useMotion";
import { useNowTick } from "./useNowTick";
import { useMobileDashboard } from "./useMobileDashboard";
import "./mobile.css";
import "./mobileLook.css";

const MediaPanel = dynamic(() => import("@/components/ui/MediaPanel"), { ssr: false });

const onlineNow = () => navigator.onLine;
const subscribeOnline = (cb: () => void) => {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => { window.removeEventListener("online", cb); window.removeEventListener("offline", cb); };
};

/** A whole-page sentence with an action: the dashboard is gone, or the server cannot be reached. */
function State({ title, children }: { title: string; children: ReactNode }) {
  return <div className="mv-state" role="status"><h1>{title}</h1>{children}</div>;
}

/**
 * The page of mobile dashboard `id` (docs/mobile.md): no 3D, the dashboard's cards with live Home Assistant states. Standalone it has a header (name, other
 * dashboards, 3D home, map, pencil); with `?embed=1` (Home Assistant's sidebar) it is only the cards.
 */
export default function MobileApp({ id }: { id: number }) {
  const { loaded, reload } = useMobileDashboard(id);
  const dashboard = loaded.status === "ready" ? loaded.dashboard : loaded.status === "error" ? loaded.dashboard : null;
  const embed = parseEmbed(location.search).embed;
  const haError = useStore((s) => s.haError);
  const sky = useStore((s) => skyKey(s.states)).split("|");
  const motion = useMotion();
  const hour = new Date(useNowTick()).getHours();
  const online = useSyncExternalStore(subscribeOnline, onlineNow, () => true);
  const note = useMobileNote((s) => s.error);
  const media = useMediaUi((s) => s.open);
  const intent = useMobileConfigUi((s) => s.intent);
  const [climate, setClimate] = useState<{ entity: string; n: number } | null>(null);

  const openClimate = useCallback((entity?: string) => setClimate({ entity: entity ?? "", n: Date.now() }), []);
  const openPlex = useCallback(() => useMediaUi.getState().show(), []);
  const cards = useDeviceCards(openClimate, openPlex);
  useHaPolling(useStore((s) => s.refreshStates));
  useHaAreas();

  // The dashboard names the Home Assistant it shows; polling waits for this (lib/haHome), so the first answer is already the right home's.
  const connection = dashboard ? dashboard.haConnection : undefined;
  useEffect(() => { if (connection !== undefined) pinHome(connection); }, [connection]);
  useEffect(() => { if (dashboard) document.title = dashboard.name; }, [dashboard]);

  const edit = useCallback(() => useMobileConfigUi.getState().show({ do: "edit", id }), [id]);
  // `?edit=1` opens the configurator once; the address is cleaned so closing it and reloading does not open it again
  const asked = useRef(false);
  useEffect(() => {
    if (!dashboard || embed || asked.current || new URLSearchParams(location.search).get("edit") !== "1") return;
    asked.current = true;
    const q = new URLSearchParams(location.search);
    q.delete("edit");
    history.replaceState(history.state, "", `${location.pathname}${q.size ? `?${q}` : ""}${location.hash}`);
    edit();
  }, [dashboard, embed, edit]);
  // whatever was changed in the configurator is shown the moment it closes
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && intent === null) reload();
    wasOpen.current = intent !== null;
  }, [intent, reload]);

  const stale = loaded.status === "error" ? "Can't reach Doshy. Showing the last saved copy." : null;
  const banner = !online ? "You are offline. Showing the last values." : haError ? "Can't reach Home Assistant right now. Showing the last values." : stale;

  return (
    <div className="app mv-app" data-embed-shell={embed ? "1" : undefined} data-accent={dashboard?.accent || undefined} data-mood={weatherMood(sky[0] || undefined, sky[1] === "1")} data-part={dayPart(hour)} data-motion={motion ? "1" : undefined}>
      {dashboard && !embed && <MobileHeader dashboard={dashboard} onEdit={edit} onMap={() => useMapUi.getState().show()} onRefresh={() => { reload(); void useStore.getState().refreshStates(); }} />}
      <main className="mv-scroll">
        {banner && <p className="mv-banner" role="status">{banner}{haError && online && <small>{haError}</small>}</p>}
        {loaded.status === "loading" && <p className="mv-wait" role="status">Loading...</p>}
        {loaded.status === "missing" && (
          <State title="This dashboard is gone">
            <p>It was deleted, or the link is wrong.</p>
            <a className="btn" href="/">Open Doshy</a>
          </State>
        )}
        {loaded.status === "error" && !dashboard && (
          <State title="Can't reach Doshy">
            <p>{loaded.message}</p>
            <button type="button" className="btn primary" onClick={reload}>Try again</button>
          </State>
        )}
        {dashboard && !embed && <MobileHero />}
        {dashboard && <MobileGrid dashboard={dashboard} />}
      </main>
      <DeviceCardPanels cards={cards} isWasher={false} openClimate={openClimate} />
      {climate && <ClimatePanel key={climate.n} entity={climate.entity || undefined} onClose={() => setClimate(null)} />}
      {media && <MediaPanel />}
      <SceneToast />
      <MapHost />
      <MobileConfigHost />
      {note && <p className="mv-toast" role="alert">{note}</p>}
    </div>
  );
}
