// Panels the Live view does not need at start. Each one loads the first time it is rendered, so the kiosk (which stays in Live) never downloads, parses or
// compiles the editors, the catalog (and the model importer / GLTF exporter behind it), the surroundings panel and the rest.
import dynamic from "next/dynamic";

export const BuildingPanel = dynamic(() => import("@/features/plan-editor/presentation/building-panel"));
export const CameraCard = dynamic(() => import("@/features/devices/presentation/camera-card"));
export const CatalogDrawer = dynamic(() => import("@/features/catalog/presentation/catalog-drawer"));
export const ClimatePanel = dynamic(() => import("./ui/ClimatePanel"));
export const CommandPalette = dynamic(() => import("./ui/CommandPalette"));
export const CurtainCard = dynamic(() => import("./ui/CurtainCard"));
export const DataPanel = dynamic(() => import("./ui/DataPanel"));
export const DeviceCard = dynamic(() => import("@/features/devices/presentation/device-card"));
export const Editor2D = dynamic(() => import("@/app/_shell/editor-2d"));
export const EntityBrowser = dynamic(() => import("@/features/devices/presentation/entity-browser"));
export const Inspector = dynamic(() => import("./Inspector"));
export const NewPlanPanel = dynamic(() => import("@/features/plans/presentation/new-plan-panel"));
export const PlanManager = dynamic(() => import("@/features/plans/presentation/plan-manager"));
export const PlexCard = dynamic(() => import("@/features/devices/presentation/plex-card"));
export const SitePanel = dynamic(() => import("@/features/site/presentation/site-panel"));
export const StatsPanel = dynamic(() => import("./ui/StatsPanel"));
export const WashCard = dynamic(() => import("./ui/WashCard"));
export const CalendarPanel = dynamic(() => import("./ui/CalendarPanel"));
export const DaylightPanel = dynamic(() => import("./ui/DaylightPanel"));
export const TracePanel = dynamic(() => import("@/features/trace/presentation/trace-panel"));
export const Timeline = dynamic(() => import("./ui/Timeline"));
export const PeopleSheet = dynamic(() => import("./ui/PeopleSheet"));
export const ScenesPanel = dynamic(() => import("./ui/ScenesPanel"));
export const RoutinesPanel = dynamic(() => import("./ui/RoutinesPanel"));
export const MaintenancePanel = dynamic(() => import("./ui/MaintenancePanel"));
export const AutomationSheet = dynamic(() => import("./ui/AutomationSheet"));
export const ArrivalSheet = dynamic(() => import("./ui/ArrivalSheet"));
export const PolyHavenModelPick = dynamic(() => import("@/features/polyhaven/presentation/poly-haven-model-pick"));
export const PolyHavenBrowser = dynamic(() => import("@/features/polyhaven/presentation/poly-haven-browser"));
export const MaterialBrowse = dynamic(() => import("@/features/polyhaven/presentation/material-browse"));
export const HomeHealthPanel = dynamic(() => import("./ui/HomeHealthPanel"));
export const AdvisorPanel = dynamic(() => import("./ui/AdvisorPanel"));
