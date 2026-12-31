// Every tool of the Tools sheet, the mode bar's pins and the command palette: one import per feature (each file calls `registerTool` when it loads).
// Imported by the dashboard and by the palette's provider list, so every tool is registered before either asks for the list. Add a line here when a feature ships a tool.
// The order of the lines is the order of the tiles inside their group (the editing tools first, then Home, Control, Insight, Explore, Manage).
import '@/features/plan-editor/application/plan-tool.registry';
import '@/features/plan-editor/application/furniture-tool.registry';
import '@/features/appliances/application/climate-tool.registry';
import '@/features/energy/application/energy-tool.registry';
import '@/features/live/application/stats-tool.registry';
import '@/features/devices/presentation/media-tool';
import '@/features/calendar/application/calendar-tool.registry';
import '@/features/alerts/application/inbox-tool.registry';
import '@/features/scenes/application/scenes-tool.registry';
import '@/features/devices/application/devices-tool.registry';
import '@/features/racks/application/racks-tool.registry';
import '@/features/routines/application/routines-tool.registry';
import '@/features/advisor/application/advisor-tool.registry';
import '@/features/anomaly/application/health-tool.registry';
import '@/features/twin-sync/application/twin-tool.registry';
import '@/features/maintenance/application/maintenance-tool.registry';
import '@/features/occupancy/application/occupancy-tool.registry';
import '@/features/health/application/health-tool.registry';
import '@/features/replay/application/replay-tool.registry';
import '@/features/time-machine/application/events-tool.registry';
import '@/features/time-machine/application/layers-tool.registry';
import '@/features/walkthrough/application/walk-tool.registry';
import '@/features/scene3d/application/exploded-tool.registry';
import '@/features/daylight/application/daylight-tool.registry';
import '@/features/sky/application/sky-tool.registry';
import '@/features/map/application/map-tool.registry';
import '@/features/plans/application/plans-tool.registry';
import '@/features/mobile/application/mobile-tool.registry';
import '@/features/sharing/application/share-tool.registry';
import '@/features/backup/application/backup-tool.registry';
import '@/features/models/application/model-fit-tool.registry';
import './shell-tools.registry';
export {};
