'use client';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { getInjection } from '@/core/di/container';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';
import type { IMediaUiService } from '@/features/devices/domain/media-ui.service.interface';
import MobileConfigHost from './mobile-config-host';
import { useMobileConfigUi } from '@/features/mobile/application/mobile-config-ui.store';
import SceneToast from '@/features/scenes/presentation/scene-toast';
import { DeviceCardPanels } from '@/components/DashboardPanels';
import { ClimatePanel } from '@/components/lazyPanels';
import { useHaAreas, useHaPolling } from '@/components/useDashboardEffects';
import { useDeviceCards } from '@/components/useDeviceCards';
import { parseEmbed } from '@/lib/embed';
import { pinHome } from '@/core/services/home-assistant/ha-home.utils';
import { parseKiosk, styleVars } from '@/features/mobile/domain/mobile-layout.utils';
import { dayPart, skyKey, weatherMood } from '@/features/mobile/domain/mobile-view.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { useMobileNote } from '@/features/mobile/application/mobile-actions.store';
import { openMap } from '@/features/mobile/application/mobile-nav.utils';
import MobileGrid from './mobile-grid';
import MobileHeader from './mobile-header';
import MobileHero from './mobile-hero';
import MobileKiosk from './mobile-kiosk';
import { useMotionLevel } from './motion.context';
import { useNowTick } from '@/features/mobile/application/use-now-tick';
import { useMobileDashboard } from '@/features/mobile/application/use-mobile-dashboard';
import './mobile.css';
import './mobile-look.css';

/** Scrolled this far (px), the header counts as "over the content". */
const SCROLLED_PX = 12;

const onlineNow = () => navigator.onLine;
const subscribeOnline = (cb: () => void) => {
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => {
    window.removeEventListener('online', cb);
    window.removeEventListener('offline', cb);
  };
};

/** A whole-page sentence with an action: the dashboard is gone, or the server cannot be reached. */
function State({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mv-state" role="status">
      <h1>{title}</h1>
      {children}
    </div>
  );
}

/**
 * The page of mobile dashboard `id` (docs/mobile.md): no 3D, the dashboard's cards with live Home Assistant states. Standalone it has a header (name, other
 * dashboards, 3D home, map, pencil); with `?embed=1` (Home Assistant's sidebar) it is only the cards. `overlay` is what the page lays over the dashboard
 * (the Map screen: another feature, so the page that composes both passes it in).
 */
export default function MobileApp({ id, overlay }: { id: number; overlay?: ReactNode }) {
  const { loaded, reload } = useMobileDashboard(id);
  const dashboard =
    loaded.status === 'ready'
      ? loaded.dashboard
      : loaded.status === 'error'
        ? loaded.dashboard
        : null;
  const embed = parseEmbed(location.search).embed;
  const haError = useStore((s) => s.haError);
  const sky = useStore((s) => skyKey(s.states)).split('|');
  const level = useMotionLevel(dashboard?.motion);
  const kiosk = parseKiosk(location.search);
  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLElement>(null);
  const hour = new Date(useNowTick()).getHours();
  const online = useSyncExternalStore(subscribeOnline, onlineNow, () => true);
  const note = useMobileNote((s) => s.error);
  const intent = useMobileConfigUi((s) => s.intent);
  const [climate, setClimate] = useState<{ entity: string; n: number } | null>(null);

  const openClimate = useCallback(
    (entity?: string) => setClimate({ entity: entity ?? '', n: Date.now() }),
    [],
  );
  const openPlex = useCallback(
    () => getInjection<IMediaUiService>(DEVICES_TYPES.MediaUiService).show(),
    [],
  );
  const cards = useDeviceCards(openClimate, openPlex);
  useHaPolling(useStore((s) => s.refreshStates));
  useHaAreas();

  // The dashboard names the Home Assistant it shows; polling waits for this (src/core/services/home-assistant/ha-home.utils.ts), so the first answer is already the right home's.
  const connection = dashboard ? dashboard.haConnection : undefined;
  useEffect(() => {
    if (connection !== undefined) pinHome(connection);
  }, [connection]);
  useEffect(() => {
    if (dashboard) document.title = dashboard.name;
  }, [dashboard]);

  const edit = useCallback(() => useMobileConfigUi.getState().show({ do: 'edit', id }), [id]);
  // `?edit=1` opens the configurator once; the address is cleaned so closing it and reloading does not open it again
  const asked = useRef(false);
  useEffect(() => {
    if (
      !dashboard ||
      embed ||
      asked.current ||
      new URLSearchParams(location.search).get('edit') !== '1'
    )
      return;
    asked.current = true;
    const q = new URLSearchParams(location.search);
    q.delete('edit');
    history.replaceState(
      history.state,
      '',
      `${location.pathname}${q.size ? `?${q}` : ''}${location.hash}`,
    );
    edit();
  }, [dashboard, embed, edit]);
  // the header is bare at the top and turns to glass once the page moves: one attribute, flipped only when it crosses the line
  useEffect(() => {
    const el = scroller.current;
    const app = root.current;
    if (!el || !app) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      if (el.scrollTop > SCROLLED_PX === (app.dataset.scrolled === '1')) return;
      if (el.scrollTop > SCROLLED_PX) app.dataset.scrolled = '1';
      else delete app.dataset.scrolled;
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(read);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      el.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);
  // whatever was changed in the configurator is shown the moment it closes
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && intent === null) reload();
    wasOpen.current = intent !== null;
  }, [intent, reload]);

  const stale =
    loaded.status === 'error' ? "Can't reach Doshy. Showing the last saved copy." : null;
  const banner = !online
    ? 'You are offline. Showing the last values.'
    : haError
      ? "Can't reach Home Assistant right now. Showing the last values."
      : stale;

  return (
    <div
      ref={root}
      className="app mv-app"
      style={dashboard ? styleVars(dashboard.style, dashboard.density) : undefined}
      data-embed-shell={embed ? '1' : undefined}
      data-accent={dashboard?.accent || undefined}
      data-mood={weatherMood(sky[0] || undefined, sky[1] === '1')}
      data-part={dayPart(hour)}
      data-motion={level !== 'off' ? '1' : undefined}
    >
      {dashboard && !embed && (
        <MobileHeader
          dashboard={dashboard}
          onEdit={edit}
          onMap={openMap}
          onRefresh={() => {
            reload();
            void useStore.getState().refreshStates();
          }}
        />
      )}
      <main className="mv-scroll" ref={scroller}>
        {banner && (
          <p className="mv-banner" role="status">
            {banner}
            {haError && online && <small>{haError}</small>}
          </p>
        )}
        {loaded.status === 'loading' && (
          <p className="mv-wait" role="status">
            Loading...
          </p>
        )}
        {loaded.status === 'missing' && (
          <State title="This dashboard is gone">
            <p>It was deleted, or the link is wrong.</p>
            {/* a full page load on purpose: the 3D home is another app, not a route of this one */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a className="btn" href="/">
              Open Doshy
            </a>
          </State>
        )}
        {loaded.status === 'error' && !dashboard && (
          <State title="Can't reach Doshy">
            <p>{loaded.message}</p>
            <button type="button" className="btn primary" onClick={reload}>
              Try again
            </button>
          </State>
        )}
        {dashboard && !embed && <MobileHero />}
        {dashboard && <MobileGrid dashboard={dashboard} />}
      </main>
      <DeviceCardPanels cards={cards} isWasher={false} openClimate={openClimate} />
      {climate && (
        <ClimatePanel
          key={climate.n}
          entity={climate.entity || undefined}
          onClose={() => setClimate(null)}
        />
      )}
      <SceneToast />
      {overlay}
      <MobileConfigHost />
      {kiosk.kiosk && !embed && <MobileKiosk idleMinutes={kiosk.idle} />}
      {note && (
        <p className="mv-toast" role="alert">
          {note}
        </p>
      )}
    </div>
  );
}
