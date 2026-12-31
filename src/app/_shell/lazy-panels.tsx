// Panels the Live view does not need at start. Each one loads the first time it is rendered, so the kiosk (which stays in Live) never downloads, parses or
// compiles the editors, the catalog (and the model importer / GLTF exporter behind it), the surroundings panel and the rest.
// A panel that takes a side of the screen shows `PanelLoading` (its frame and a skeleton, in its place) while its code arrives: see `lazyPanel`.
import dynamic from 'next/dynamic';
import type { ComponentType } from 'react';
import PanelLoading from '@/core/components/ui/panel-loading';

/** A lazily loaded panel that shows a skeleton frame titled `title` on `side` while it loads. */
function lazyPanel<P extends object>(
  load: () => Promise<{ default: ComponentType<P> }>,
  title: string,
  side: 'left' | 'right' = 'left',
) {
  return dynamic(load, { loading: () => <PanelLoading title={title} side={side} /> });
}

/**
 * A lazily loaded piece that shows nothing while its code arrives (a sheet, a card, the palette, the editor). `next/dynamic` without a `loading` option has no Suspense boundary of its own:
 * the first open would suspend up to the dashboard's boundary, which hides the whole screen behind the boot splash for a moment and drops the keyboard focus.
 */
function lazyOverlay<P extends object>(load: () => Promise<{ default: ComponentType<P> }>) {
  return dynamic(load, { loading: () => null });
}

export const BuildingPanel = lazyPanel(
  () => import('@/features/plan-editor/presentation/building-panel'),
  'Building',
);
export const CameraCard = lazyOverlay(() => import('@/features/devices/presentation/camera-card'));
export const CatalogDrawer = lazyPanel(
  () => import('@/features/catalog/presentation/catalog-drawer'),
  'Furniture',
);
export const ClimatePanel = lazyPanel(
  () => import('@/features/appliances/presentation/climate-panel'),
  'Climate',
);
export const CommandPalette = lazyOverlay(
  () => import('@/features/commands/presentation/command-palette'),
);
export const CurtainCard = lazyOverlay(
  () => import('@/features/appliances/presentation/curtain-card'),
);
export const DeviceCard = lazyOverlay(() => import('@/features/devices/presentation/device-card'));
export const Editor2D = lazyOverlay(() => import('./editor-2d'));
export const EntityBrowser = lazyPanel(
  () => import('@/features/devices/presentation/entity-browser'),
  'Entities',
);
export const Inspector = lazyPanel(() => import('./inspector'), 'Inspector', 'right');
export const NewPlanPanel = lazyPanel(
  () => import('@/features/plans/presentation/new-plan-panel'),
  'New plan',
);
export const PlanManager = lazyPanel(
  () => import('@/features/plans/presentation/plan-manager'),
  'Plans',
);
export const PlexCard = lazyPanel(() => import('@/features/devices/presentation/plex-card'), 'TV');
export const SitePanel = lazyPanel(
  () => import('@/features/site/presentation/site-panel'),
  'Surroundings',
);
export const StatsPanel = lazyPanel(
  () => import('@/features/live/presentation/stats-panel'),
  'Statistics',
  'right',
);
export const WashCard = lazyOverlay(() => import('@/features/appliances/presentation/wash-card'));
export const CalendarPanel = lazyPanel(
  () => import('@/features/calendar/presentation/calendar-panel'),
  'Calendar',
  'right',
);
export const DaylightPanel = lazyPanel(
  () => import('@/features/daylight/presentation/daylight-panel'),
  'Sunlight',
);
export const TracePanel = lazyPanel(() => import('./floor-plan-panel'), 'Trace');
export const Timeline = lazyOverlay(() => import('@/features/replay/presentation/timeline'));
export const LayersSheet = lazyPanel(() => import('./layers-sheet'), 'Layers', 'right');
export const PeopleSheet = lazyOverlay(
  () => import('@/features/presence/presentation/people.sheet'),
);
export const OccupancySheet = lazyOverlay(
  () => import('@/features/occupancy/presentation/occupancy.sheet'),
);
export const HealthPanel = lazyOverlay(() => import('@/features/health/presentation/health.sheet'));
export const ScenesPanel = lazyPanel(
  () => import('@/features/scenes/presentation/scenes-panel'),
  'Scenes',
);
export const RoutinesPanel = lazyPanel<{ onClose: () => void }>(
  () =>
    import('@/features/routines/presentation/routines-panel').then((m) => ({
      default: m.RoutinesPanel,
    })),
  'Routines',
);
export const MaintenancePanel = lazyPanel(
  () => import('@/features/maintenance/presentation/maintenance-panel'),
  'Maintenance',
);
export const PolyHavenModelPick = lazyOverlay(
  () => import('@/features/polyhaven/presentation/poly-haven-model-pick'),
);
export const PolyHavenBrowser = lazyOverlay(
  () => import('@/features/polyhaven/presentation/poly-haven-browser'),
);
export const MaterialBrowse = lazyOverlay(
  () => import('@/features/polyhaven/presentation/material-browse'),
);
export const HomeHealthPanel = lazyPanel(
  () => import('@/features/anomaly/presentation/home-health-panel'),
  'Home health',
);
export const AdvisorPanel = lazyPanel(
  () => import('@/features/advisor/presentation/advisor-panel'),
  'Advisor',
);
export const TwinPanel = lazyPanel(() => import('./twin-host'), 'Twin health');
export const ToolsSheet = lazyOverlay(() => import('./tools-sheet'));
export const ScenePopover = lazyOverlay(() => import('./scene-popover'));
export const RackPanel = lazyPanel(
  () => import('@/features/racks/presentation/rack-panel'),
  'Rack',
  'right',
);
export const RackDeleteDialog = lazyOverlay(
  () => import('@/features/racks/presentation/rack-delete-dialog'),
);

// The plan tool bars (one chunk for all of them) and the panels that only exist while open: nothing of them downloads until the first time they show (they were static imports of the dashboard).
export const PlanToolBars = lazyOverlay(() => import('./plan-tool-bars'));
export const EnergyPanel = lazyPanel(
  () => import('@/features/energy/presentation/energy-panel'),
  'Energy',
  'right',
);
export const InboxPanel = lazyPanel(
  () => import('@/features/alerts/presentation/inbox-panel'),
  'Inbox',
  'right',
);
export const MediaPanel = lazyPanel(
  () => import('@/features/devices/presentation/media-panel'),
  'Media',
  'right',
);
export const ShortcutsOverlay = lazyOverlay(() => import('@/core/components/ui/shortcuts-overlay'));
/** The exploded view's control: it only draws while the house is lifted apart, so nothing of it downloads before that. */
export const ExplodedBar = lazyOverlay(
  () => import('@/features/scene3d/presentation/exploded-bar'),
);
