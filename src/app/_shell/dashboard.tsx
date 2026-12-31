'use client';
import { useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { levelsOf } from '@/features/plans/domain/levels.utils';
import { isTvIn, pickTv } from '@/features/devices/domain/plex.utils';
import { isOn } from '@/features/devices/domain/light.utils';
import { roomLightEntities } from '@/features/plans/domain/rooms.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { selectStates } from '@/features/devices/domain/states-merge.utils';
import { openPanels, type PanelKey } from './one-panel.utils';
import { useVp } from '@/core/hooks/use-vp';
import Atmosphere from '@/features/sky/presentation/atmosphere';
import Brand, { type HaStatus } from './brand';
import { PlanSheet } from '@/features/plans/presentation/plan-switcher';
import usePlanEffects from '@/features/plans/application/use-plan-effects';
import { useSiteSession } from '@/features/site/application/use-site-session';
import CompassHud from './compass-hud';
import WashWatch from '@/features/appliances/presentation/wash-watch';
import { washdataOf } from '@/features/appliances/domain/washdata.utils';
import ModeBar from './mode-bar';
import ModeHint from './mode-hint';
import './tools.registry';
import { ToolHostContext } from './tool-shell.context';
import { toolShellOf } from './use-tool-shell';
import { runTool } from '@/features/tools/application/run-tool.utils';
import { toolById } from '@/features/tools/application/tool-registry.store';
import SyncStatus from '@/features/plans/presentation/sync-status';
import OfflineClient from '@/features/offline/presentation/offline-client';
import TipLayer from '@/core/components/ui/tip-layer';
import '@/core/components/ui/hud-slots.css';
import './skip-link.css';
import Letterbox from '@/features/wall-display/presentation/letterbox';
import LiveBar from './live-bar';
import LevelSwitcher from '@/features/plans/presentation/level-switcher';
import useWideScreen from '@/core/hooks/use-wide-screen';
import { useLayersUi } from '@/features/time-machine/application/layers-ui.store';
import ThermalHost from '@/features/thermal/presentation/thermal-host';
import LayersPill from './layers-pill';
import './overlay-layers.registry';
import RainOverlay from '@/features/weather/presentation/rain-overlay';
import OpeningToolbar from '@/features/plan-editor/presentation/opening-toolbar';
import PillarToolbar from '@/features/plan-editor/presentation/pillar-toolbar';
import WallToolbar from '@/features/plan-editor/presentation/wall-toolbar';
import MeasureBar from '@/features/measure/presentation/measure-bar';
import AnnotateBar from '@/features/plan-editor/presentation/annotate-bar';
import UtilityBar from '@/features/utilities/presentation/utility-bar';
import CircuitBar from '@/features/utilities-layers/presentation/circuit-bar';
import WifiSurveyBar from '@/features/utilities-layers/presentation/wifi-survey-bar';
import RoomRail from '@/features/plans/presentation/room-rail';
import RoomDevices from '@/features/devices/presentation/room-devices';
import RoomIsolate from '@/features/plans/presentation/room-isolate';
import { useRoomSheet } from '@/core/components/ui/room-sheet.store';
import Scene3D from './scene-3d';
import ExplodedBar from '@/features/scene3d/presentation/exploded-bar';
import ShortcutsOverlay from '@/core/components/ui/shortcuts-overlay';
import NoticesTray from './notices-tray';
import ToolRail from './tool-rail';
import EnergyPanel from '@/features/energy/presentation/energy-panel';
import { useEnergyUi } from '@/features/energy/application/energy-ui.store';
import InboxPanel from '@/features/alerts/presentation/inbox-panel';
import { useInbox } from '@/features/alerts/application/inbox.store';
import CalendarCard from '@/features/calendar/presentation/calendar-card';
import { useCalendar } from '@/features/calendar/application/calendar.store';
import { usePeopleUi } from '@/features/presence/application/people-ui.store';
import { useOccupancyUi } from '@/features/occupancy/application/occupancy-ui.store';
import { useHealthUi } from '@/features/health/application/health-ui.store';
import MediaPanel from '@/features/devices/presentation/media-panel';
import MiniPlayer from '@/features/devices/presentation/mini-player';
import { useMediaUi } from '@/features/devices/application/media-ui.store';
import GlanceStrip from './glance-strip';
import useHotkeys from './use-hotkeys';
import CompactStrip from './compact-strip';
import { useChromeUi } from '@/core/components/ui/chrome-ui.store';
import { DeviceCardPanels, LeftPanels } from './dashboard-panels';
import {
  CalendarPanel,
  CatalogDrawer,
  CommandPalette,
  Editor2D,
  Inspector,
  PeopleSheet,
  OccupancySheet,
  HealthPanel,
  StatsPanel,
  ScenePopover,
  ToolsSheet,
} from './lazy-panels';
import { LayersSheet, RackDeleteDialog, RackPanel, Timeline } from './lazy-panels';
import { useRackDelete } from '@/features/racks/application/rack-delete.store';
import { useRackUi } from '@/features/racks/application/rack-ui.store';
import { AskAssist } from './ask-assist';
import { COMMAND_PROVIDERS } from './command-providers.registry';
import { AutomationHost } from '@/features/automations/presentation/automation-host';
import ArrivalHost from '@/features/arrival/presentation/arrival-host';
import SkyChartHost from '@/features/sky/presentation/sky-chart-host';
import MapHost from '@/features/map/presentation/map-host';
import ShareHost from './share-host';
import BackupHost from './backup-host';
import ModelFitHost from './model-fit-host';
import ModelDropHost from './model-drop-host';
import MobileConfigHost from '@/features/mobile/presentation/mobile-config-host';
import MaintenanceDriver from '@/features/maintenance/presentation/maintenance-driver';
import WalkHud from '@/features/walkthrough/presentation/walk-hud';
import { useReplay } from '@/features/replay/application/replay.store';
import { useReplayEffects } from '@/features/replay/application/use-replay-effects';
import {
  useCalendarLeavesRoom,
  useDashboardKeys,
  useHaAreas,
  useHaPolling,
  useOpenCatalogOnDrop,
  useResetOnView,
} from './use-dashboard-effects';
import { usePanelStack } from './use-panel-stack';
import { useSkyChartUi } from '@/features/sky/application/sky-chart-ui.store';
import { useMapUi } from '@/features/map/application/map.store';
import { useMobileConfigUi } from '@/features/mobile/application/mobile-config-ui.store';
import { useDeviceCards } from './use-device-cards';
import { useLeftPanel } from './use-left-panel';
import { HomeHealthDriver } from '@/features/anomaly/presentation/home-health-driver';
import AdvisorDriver from '@/features/advisor/presentation/advisor-driver';
import { TwinDriver } from '@/features/twin-sync/presentation/twin-driver';
import { openSettings } from '@/core/lib/settings-ui.utils';
import SettingsHost from './settings-host';
import SplashHold from './splash-hold';

const entityCount = selectStates((states) => Object.keys(states).length);
const tvPick = selectStates(pickTv);

/** The whole screen: the 3D scene or the plan editor, the HUD around it, and every panel that slides over it. */
export default function Dashboard() {
  const view = useStore((s) => s.view);
  const haError = useStore((s) => s.haError);
  const hasSel = useStore((s) => s.sel !== null);
  const cinema = useStore((s) => s.cinema);
  const tool = useStore((s) => s.tool);
  const live = view === 'live';
  const compact = useVp().vp !== 'regular'; // tiny and small screens: top strip + bottom mode bar + menu sheet, one panel at a time
  const tools = useChromeUi((s) => s.tools);
  const sceneStore = useChromeUi((s) => s.scene);
  const sceneOn = sceneStore && (live || view === 'ha'); // the Scene popover belongs to Live and Link
  useEffect(() => {
    if (sceneStore && !sceneOn) useChromeUi.getState().setScene(false);
  }, [sceneStore, sceneOn]);
  const wide = useWideScreen(); // from 1600 px the House now card may stay pinned open
  const house = useChromeUi((s) => s.house);
  const plansSheet = useChromeUi((s) => s.plans);
  const multiLevel = useStore((s) => levelsOf(s.plan).length > 1);
  const [catalog, setCatalog] = useState(false);
  const [palette, setPalette] = useState(false);
  const [help, setHelp] = useState(false);
  const [stats, setStats] = useState(false); // right-docked statistics slide-over
  const energy = useEnergyUi((s) => s.open);
  const inbox = useInbox((s) => s.open);
  const roomSheet = useRoomSheet((s) => s.room !== null); // the device sheet takes the right edge: the live bar steps aside
  const media = useMediaUi((s) => s.open); // the media panel also takes the right edge
  const cal = useCalendar((s) => s.open);
  const replayOpen = useReplay((s) => s.open); // the history time bar (lazy: only mounted while open)
  const layersOpen = useLayersUi((s) => s.open); // the Layers sheet: overlay, time, events (lazy: only mounted while open)
  const rackOpen = useRackUi((s) => s.open !== null); // the Rack panel (lazy: nothing of it loads until a rack is opened)
  const rackDeleting = useRackDelete((s) => s.id !== null); // the question asked before a rack that holds equipment is deleted
  const people = usePeopleUi((s) => s.open); // the People sheet is a modal: it does not take a panel slot
  const whoIsWhere = useOccupancyUi((s) => s.open); // so is the Who is where sheet
  const healthOpen = useHealthUi((s) => s.open); // and the Health sheet (lazy: nothing runs while it is closed)
  const isolated = useStore((s) => s.isolatedRoom !== null); // the room view docks its device list at the right
  const skyChart = useSkyChartUi((s) => s.open); // the full-screen layers (night sky, map, mobile dashboards) join the Esc stack
  const mapOpen = useMapUi((s) => s.open);
  const mobileConfig = useMobileConfigUi((s) => s.intent !== null);

  const lp = useLeftPanel(setCatalog);
  const { left, setLeft, climate, openClimate } = lp;
  usePlanEffects();
  useSiteSession();
  const cards = useDeviceCards(openClimate, lp.openPlex);
  const { device, camera, curtain } = cards;

  useHaPolling(useStore((s) => s.refreshStates));
  useHaAreas();
  useResetOnView(view, {
    setCatalog,
    setStats,
    closeCards: cards.closeAll,
    setLeftBrowser: (open) => setLeft(open ? { kind: 'browser', q: '', n: Date.now() } : null),
  });
  useOpenCatalogOnDrop(view, setCatalog);
  useCalendarLeavesRoom(cal);
  useHotkeys({
    palette: () => setPalette((p) => !p),
    help: () => setHelp((h) => !h),
    catalog: () => {
      setLeft(null);
      setCatalog((c) => !c);
    },
    modalOpen: palette || help,
  });
  useDashboardKeys({
    palette,
    help,
    toggleBrowser: lp.toggleBrowser,
    toggleClimate: lp.toggleClimate,
    togglePlex: lp.togglePlex,
    setStats,
  });
  useReplayEffects(live, palette || help);

  const open = openPanels({
    tools,
    scene: sceneOn,
    house,
    plans: plansSheet,
    live,
    stats,
    energy,
    inbox,
    media,
    cal,
    roomSheet,
    layers: layersOpen,
    rack: rackOpen,
    left: !!left,
    catalog,
    device: !!device,
    camera: !!camera,
    curtain: !!curtain,
    history: replayOpen,
    sky: skyChart,
    map: mapOpen,
    mobile: mobileConfig,
  });
  const closers: Record<PanelKey, () => void> = {
    tools: () => useChromeUi.getState().setTools(false),
    scene: () => useChromeUi.getState().setScene(false),
    house: () => useChromeUi.getState().setHouse(false),
    plans: () => useChromeUi.getState().setPlans(false),
    stats: () => setStats(false),
    energy: () => useEnergyUi.getState().set(false),
    inbox: () => useInbox.getState().setOpen(false),
    media: () => useMediaUi.getState().close(),
    calendar: () => useCalendar.getState().close(),
    roomSheet: () => useRoomSheet.getState().close(),
    left: () => setLeft(null),
    catalog: () => setCatalog(false),
    device: cards.closeDevice,
    camera: cards.closeCamera,
    curtain: cards.closeCurtain,
    layers: () => useLayersUi.getState().close(),
    rack: () => useRackUi.getState().closeRack(),
    history: () => useReplay.getState().close(),
    sky: () => useSkyChartUi.getState().close(),
    map: () => useMapUi.getState().close(),
    mobile: () => useMobileConfigUi.getState().close(),
  };
  usePanelStack(open, closers, compact, palette || help);

  /** The Tools sheet shows the TV tool only when the plan has a TV linked to a TV entity. */
  const hasTv = useStore((s) =>
    s.plan.items.some((i) => i.entity && isTvIn(tvPick(s), s.states, i.entity)),
  );
  // the lights linked to furniture: a new array only when the list itself changes, so dragging a sofa does not re-render the dashboard
  const linked = useStore(
    useShallow((s) => [
      ...new Set(s.plan.rooms.flatMap((r) => roomLightEntities(s.plan, r, s.states))),
    ]),
  );
  const litCount = useStore((s) => linked.filter((id) => isOn(s.states[id])).length);
  const entities = useStore(entityCount);
  const washDevice = useStore((s) => !!device && !!washdataOf(s.states, device.entity));
  const status: HaStatus = haError ? 'offline' : entities === 0 ? 'loading' : 'online';
  const rightEdgeFree =
    !stats &&
    !energy &&
    !inbox &&
    !roomSheet &&
    !media &&
    !cal &&
    !layersOpen &&
    !(rackOpen && live);
  const rightPanel = !rightEdgeFree || isolated; // a panel owns the right edge: the centred stacks keep clear of it (src/app/layers.css)
  const shell = toolShellOf({
    lp,
    catalog,
    setCatalog,
    stats,
    setStats,
    palette,
    setPalette,
    help,
    setHelp,
    scene: sceneOn,
  });

  return (
    <div
      className={`app view-${view} ${cinema ? 'cinema' : ''} ${multiLevel ? 'multi-level' : ''} ${left || catalog ? 'hud-l-panel' : ''} ${rightPanel ? 'hud-r-panel' : ''}`}
    >
      <a className="skip-link" href="#doshy-main">
        Skip to the scene
      </a>
      <a className="skip-link" href="#doshy-modes">
        Skip to the mode bar
      </a>
      <Atmosphere view={view} />

      {/* the provider sits inside the chrome only: a context above the 3D canvas is bridged into it and would re-render the scene on every dashboard render */}
      <ToolHostContext.Provider value={{ shell, hasTv }}>
        <div className="chrome">
          {!compact && <Brand status={status} entities={entities} onPlans={lp.openPlans} />}
          <OfflineClient />
          <LevelSwitcher />
          {compact ? (
            <CompactStrip status={status} lit={litCount} total={linked.length} live={live} />
          ) : (
            <GlanceStrip
              lit={litCount}
              total={linked.length}
              climate={!!climate}
              onClimate={lp.toggleClimate}
            />
          )}
          {compact && (tools || plansSheet || (house && live)) && (
            <div
              className="csheet-scrim"
              aria-hidden
              onClick={() => useChromeUi.setState({ tools: false, house: false, plans: false })}
            />
          )}
          {!compact && (tools || sceneOn) && (
            <div
              className={tools ? 'tools-scrim' : 'scene-scrim'}
              aria-hidden
              onClick={() => useChromeUi.setState({ tools: false, scene: false })}
            />
          )}
          {live && compact && house && (
            <LiveBar sheet={() => useChromeUi.getState().setHouse(false)} />
          )}
          {live && compact && replayOpen && <Timeline />}
          {view === 'furniture' && catalog && <CatalogDrawer onClose={() => setCatalog(false)} />}
          <LeftPanels lp={lp} view={view} />
          <ThermalHost />
          {stats && live && <StatsPanel onClose={() => setStats(false)} />}
          {layersOpen && live && <LayersSheet />}
          {rackOpen && live && <RackPanel />}
          {energy && live && <EnergyPanel onClose={() => useEnergyUi.getState().set(false)} />}
          {inbox && <InboxPanel />}
          {cal && <CalendarPanel />}
          {live && <MediaPanel />}
          <div className="hud-slot hud-top">
            <NoticesTray onGraphics={() => openSettings('graphics')} />
            <SyncStatus />
            {live && <RoomIsolate />}
            {view !== 'plan' && <ExplodedBar />}
          </div>
          {people && <PeopleSheet />}
          {whoIsWhere && <OccupancySheet />}
          {healthOpen && <HealthPanel />}
          {compact && plansSheet && (
            <PlanSheet onNew={() => lp.openPlans({ do: 'new' })} onManage={() => lp.openPlans()} />
          )}
          <WashWatch />
          <DeviceCardPanels cards={cards} isWasher={washDevice} openClimate={openClimate} />
          {view === 'plan' && (tool === 'door' || tool === 'window') && <OpeningToolbar />}
          {view === 'plan' && tool === 'pillar' && <PillarToolbar />}
          {view === 'plan' && tool === 'wall' && <WallToolbar />}
          {view === 'plan' && tool === 'ruler' && <MeasureBar />}
          {view === 'plan' && tool === 'annotate' && <AnnotateBar />}
          {view === 'plan' && tool === 'pipes' && <UtilityBar />}
          {view === 'plan' && tool === 'circuits' && <CircuitBar />}
          {view === 'plan' && tool === 'wifi' && <WifiSurveyBar />}
          {!live &&
            (hasSel || tool === 'paint' || tool === 'garden' || tool === 'lines') &&
            !(compact && (left || catalog)) && <Inspector />}
          <ModeHint />
          <ModeBar onPalette={() => setPalette(true)} />
          {/* after the mode bar in the DOM: the mini player and the history bar come after it in the tab order (hud-slots.css places the slot) */}
          <div className="hud-slot hud-bottom">
            {live && !compact && replayOpen && <Timeline />}
            {live && linked.length === 0 && status !== 'loading' && (
              <p className="mode-hint hud">
                Link furniture to Home Assistant lights in Link mode and they will glow here.
              </p>
            )}
            {live && !compact && <MiniPlayer />}
          </div>
          {live && !(compact && (open.size > 0 || replayOpen)) && <LayersPill />}
          {tools && <ToolsSheet />}
          {sceneOn && <ScenePopover />}
          <div className="hud-slot hud-left">
            {(compact ? live && open.size === 0 : live && !left) && (
              <RoomRail compact={!live} loading={status === 'loading'} />
            )}
          </div>
          <div className="hud-slot hud-right">
            {live && !compact && !isolated && (house || (wide && rightEdgeFree)) && (
              <LiveBar onClose={house ? () => useChromeUi.getState().setHouse(false) : undefined} />
            )}
            {live && !compact && wide && rightEdgeFree && !isolated && <CalendarCard />}
            {live && !compact && !isolated && <CompassHud />}
          </div>
          <ToolRail left={!!left} onCloseLeft={lp.closeLeft} onBrowse={lp.openBrowser} />
          <RoomDevices />
          <WalkHud />
        </div>
      </ToolHostContext.Provider>
      {/* the scene is last in the DOM so its markers follow the strip, the mode bar and the panels in the tab order; stacking comes from z-index (the stage has none, the chrome a positive one), not from this order */}
      <main
        className="stage"
        id="doshy-main"
        tabIndex={-1}
        aria-label="Home scene"
        key={view === 'plan' ? 'plan' : 'scene'}
      >
        {view === 'plan' ? <Editor2D /> : <Scene3D />}
      </main>

      <TipLayer />
      <RainOverlay />
      <Letterbox />
      {palette && (
        <CommandPalette
          onClose={() => setPalette(false)}
          providers={COMMAND_PROVIDERS}
          assist={AskAssist}
          onBrowser={lp.openBrowser}
          onDevice={(entity) => cards.openDevice({ entity })}
          onBuilding={lp.openBuilding}
          onSite={lp.openSite}
          onTrace={lp.openTrace}
          onData={() => openSettings('data')}
          onGraphics={() => openSettings('graphics')}
          onPlans={lp.openPlans}
          onTool={(id) => {
            const tool = toolById(id);
            if (tool) runTool(tool, shell, 'open');
          }}
        />
      )}
      <SettingsHost onHomes={() => lp.openPlans({ do: 'homes' })} />
      <AutomationHost />
      <ArrivalHost />
      <SkyChartHost />
      <MapHost />
      <ShareHost />
      <BackupHost />
      <ModelFitHost />
      <ModelDropHost />
      <MobileConfigHost />
      <MaintenanceDriver />
      <HomeHealthDriver />
      <TwinDriver />
      {rackDeleting && <RackDeleteDialog />}
      <AdvisorDriver />
      {help && <ShortcutsOverlay onClose={() => setHelp(false)} />}
      <SplashHold />
    </div>
  );
}
