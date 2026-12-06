// Panels the Live view does not need at start. Each one loads the first time it is rendered, so the kiosk (which stays in Live) never downloads, parses or
// compiles the editors, the catalog (and the model importer / GLTF exporter behind it), the surroundings panel and the rest.
import dynamic from 'next/dynamic';

export const BuildingPanel = dynamic(
  () => import('@/features/plan-editor/presentation/building-panel'),
);
export const CameraCard = dynamic(() => import('@/features/devices/presentation/camera-card'));
export const CatalogDrawer = dynamic(
  () => import('@/features/catalog/presentation/catalog-drawer'),
);
export const ClimatePanel = dynamic(
  () => import('@/features/appliances/presentation/climate-panel'),
);
export const CommandPalette = dynamic(
  () => import('@/features/commands/presentation/command-palette'),
);
export const CurtainCard = dynamic(() => import('@/features/appliances/presentation/curtain-card'));
export const DataPanel = dynamic(() => import('./data-panel'));
export const DeviceCard = dynamic(() => import('@/features/devices/presentation/device-card'));
export const Editor2D = dynamic(() => import('./editor-2d'));
export const EntityBrowser = dynamic(
  () => import('@/features/devices/presentation/entity-browser'),
);
export const Inspector = dynamic(() => import('./inspector'));
export const NewPlanPanel = dynamic(() => import('@/features/plans/presentation/new-plan-panel'));
export const PlanManager = dynamic(() => import('@/features/plans/presentation/plan-manager'));
export const PlexCard = dynamic(() => import('@/features/devices/presentation/plex-card'));
export const SitePanel = dynamic(() => import('@/features/site/presentation/site-panel'));
export const StatsPanel = dynamic(() => import('@/features/live/presentation/stats-panel'));
export const WashCard = dynamic(() => import('@/features/appliances/presentation/wash-card'));
export const CalendarPanel = dynamic(
  () => import('@/features/calendar/presentation/calendar-panel'),
);
export const DaylightPanel = dynamic(
  () => import('@/features/daylight/presentation/daylight-panel'),
);
export const TracePanel = dynamic(() => import('./floor-plan-panel'));
export const Timeline = dynamic(() => import('@/features/replay/presentation/timeline'));
export const LayersSheet = dynamic(() => import('./layers-sheet'));
export const PeopleSheet = dynamic(() => import('@/features/presence/presentation/people.sheet'));
export const OccupancySheet = dynamic(
  () => import('@/features/occupancy/presentation/occupancy.sheet'),
);
export const ScenesPanel = dynamic(() => import('@/features/scenes/presentation/scenes-panel'));
export const RoutinesPanel = dynamic(() =>
  import('@/features/routines/presentation/routines-panel').then((m) => m.RoutinesPanel),
);
export const MaintenancePanel = dynamic(
  () => import('@/features/maintenance/presentation/maintenance-panel'),
);
export const PolyHavenModelPick = dynamic(
  () => import('@/features/polyhaven/presentation/poly-haven-model-pick'),
);
export const PolyHavenBrowser = dynamic(
  () => import('@/features/polyhaven/presentation/poly-haven-browser'),
);
export const MaterialBrowse = dynamic(
  () => import('@/features/polyhaven/presentation/material-browse'),
);
export const HomeHealthPanel = dynamic(
  () => import('@/features/anomaly/presentation/home-health-panel'),
);
export const AdvisorPanel = dynamic(() => import('@/features/advisor/presentation/advisor-panel'));
export const TwinPanel = dynamic(() => import('./twin-host'));
export const ToolsSheet = dynamic(() => import('./tools-sheet'));
export const ScenePopover = dynamic(() => import('./scene-popover'));
