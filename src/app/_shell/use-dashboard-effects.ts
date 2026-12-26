import { useModelDrop } from '@/features/catalog/application/model-drop.store';
import { useEffect } from 'react';
import { useAreas } from '@/features/devices/application/ha-areas.store';
import { cycleLayer } from '@/features/live/application/use-layer-choice';
import { useStore } from '@/features/plans/application/plans.store';
import { useRoomSheet } from '@/core/components/ui/room-sheet.store';
import { useCalendar } from '@/features/calendar/application/calendar.store';
import { useChromeUi } from '@/core/components/ui/chrome-ui.store';
import { useEnergyUi } from '@/features/energy/application/energy-ui.store';
import { useInbox } from '@/features/alerts/application/inbox.store';
import { isTypingTarget } from '@/core/utils/is-typing-target.utils';
import { useMediaUi } from '@/features/devices/application/media-ui.store';

const POLL_MS = 3000;

/** Home Assistant states every few seconds. A hidden tab (screen off, another window in front) polls nothing; it catches up the moment it is shown again. */
export function useHaPolling(refreshStates: () => Promise<void>) {
  useEffect(() => {
    const tick = () => {
      if (!document.hidden) void refreshStates();
    };
    tick();
    const t = setInterval(tick, POLL_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [refreshStates]);
}

/** The Home Assistant areas, loaded once. */
export function useHaAreas() {
  useEffect(() => {
    void useAreas.getState().load();
  }, []);
}

type ViewReset = {
  setCatalog: (open: boolean) => void;
  setStats: (open: boolean) => void;
  /** Open the entity browser (Link mode) or close the left panel. */
  setLeftBrowser: (open: boolean) => void;
  closeCards: () => void;
};

/** Each mode opens with its own panel: Furniture the catalog, Home Assistant the entity browser, the rest nothing. Everything else closes. */
export function useResetOnView(
  view: string,
  { setCatalog, setStats, setLeftBrowser, closeCards }: ViewReset,
) {
  useEffect(() => {
    const tiny = document.documentElement.dataset.vp !== 'regular'; // a sheet over the scene on entering a mode is wrong on a compact screen
    setCatalog(view === 'furniture' && !tiny);
    setStats(false);
    useEnergyUi.getState().set(false);
    closeCards();
    useRoomSheet.getState().close();
    useMediaUi.getState().close();
    useChromeUi.setState({ tools: false, house: false });
    setLeftBrowser(view === 'ha' && !tiny);
    // only a change of mode resets: the callbacks are stable setters
  }, [view]);
}

/** The calendar takes the whole right edge, which the room view's device list also uses: opening it leaves the room view. (One panel per edge is `usePanelStack`.) */
export function useCalendarLeavesRoom(cal: boolean) {
  useEffect(() => {
    if (cal) useStore.getState().setIsolatedRoom(null);
  }, [cal]);
}

type Keys = {
  palette: boolean;
  help: boolean;
  toggleBrowser: () => void;
  toggleClimate: () => void;
  togglePlex: () => void;
  setStats: (update: (open: boolean) => boolean) => void;
};

/** Single-key shortcuts that open a panel (useHotkeys owns the rest). None fire while typing, with a modifier, with the palette or help open, or in cinema mode. */
export function useDashboardKeys({
  palette,
  help,
  toggleBrowser,
  toggleClimate,
  togglePlex,
  setStats,
}: Keys) {
  // E opens the entity browser, H the thermostat, S statistics, P Plex, L the live layer, N energy
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (
        (k !== 'e' && k !== 'h' && k !== 's' && k !== 'p' && k !== 'l' && k !== 'n') ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        palette ||
        help ||
        useStore.getState().cinema
      )
        return;
      if (isTypingTarget(e.target)) return;
      const v = useStore.getState().view;
      if (k === 'e' && v !== 'ha' && v !== 'live') return;
      if (k !== 'e' && v !== 'live') return; // thermostat, statistics, Plex and live layers are Live-mode panels
      e.preventDefault();
      if (k === 'e') toggleBrowser();
      else if (k === 's') setStats((x) => !x);
      else if (k === 'n') useEnergyUi.getState().toggle();
      else if (k === 'p') togglePlex();
      else if (k === 'l') cycleLayer();
      else toggleClimate();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // I opens the inbox (notifications and updates) in every mode; D the calendar (D for diary, since C is cinema); M the media panel (Live mode only)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (
        (k !== 'i' && k !== 'd' && k !== 'm') ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        palette ||
        help ||
        useStore.getState().cinema
      )
        return;
      if (k === 'm' && useStore.getState().view !== 'live') return;
      if (isTypingTarget(e.target)) return;
      e.preventDefault();
      if (k === 'i') useInbox.getState().toggle();
      else if (k === 'd') useCalendar.getState().toggle();
      else useMediaUi.getState().toggle();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [palette, help]);
}

/** Files dropped on the app (`model-drop-host.tsx`) open the furniture drawer, which takes them into the finder's "From my computer". Only the furniture view has the drawer: the host switches to it. */
export function useOpenCatalogOnDrop(view: string, setCatalog: (open: boolean) => void) {
  const dropped = useModelDrop((s) => s.files !== null);
  useEffect(() => {
    if (dropped && view === 'furniture') setCatalog(true);
  }, [dropped, view, setCatalog]);
}
