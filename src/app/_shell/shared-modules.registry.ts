// Modules that dozens of lazy chunks share (the Sheet and HUD panel shells, the state components, small domain tables, the most used icons). Turbopack gives a lazy chunk only the modules its parent chunk group does not already hold, and a module that two sibling lazy groups need is copied into both, so
// without this file each of them was repeated 4 to 40 times (about 3 MB of the static JS, docs/performance-load.md). Imported by `theme-class.tsx`, a client component of the root layout, so they download once with the first scripts and every lazy group finds them already there.
// Pure modules only: nothing here creates a store, registers a service or touches the browser at import. Regenerate the list with `node scripts/perf/bundle-report.mjs --dups` after a build when the budget check grows.
import '@/core/components/ui/data-bits';
import '@/core/components/ui/empty-state';
import '@/core/components/ui/error-state';
import '@/core/components/ui/eyebrow';
import '@/core/components/ui/hud-panel';
import '@/core/components/ui/mono-label';
import '@/core/components/ui/num-field';
import '@/core/components/ui/numeral';
import '@/core/components/ui/panel-state';
import '@/core/components/ui/piece-dialog';
import '@/core/components/ui/segmented';
import '@/core/components/ui/sheet';
import '@/core/components/ui/skeleton';
import '@/core/components/ui/sparkline';
import '@/core/hooks/use-dismiss';
import '@/core/hooks/use-focus-trap';
import '@/core/hooks/use-free-area';
import '@/core/hooks/use-now';
import '@/core/hooks/use-reduced-motion';
import '@/core/hooks/use-restore-focus';
import '@/core/hooks/use-roving-toolbar';
import '@/core/lib/recover.utils';
import '@/core/lib/view-inset.utils';
import '@/core/utils/base64.utils';
import '@/core/utils/escape-claim.utils';
import '@/core/utils/focus-trap.utils';
import '@/core/utils/image-sniff.utils';
import '@/core/utils/is-typing-target.utils';
import '@/core/utils/lru-cache.utils';
import '@/core/utils/retainer.utils';
import '@/core/utils/roving.utils';
import '@/core/utils/safe-markdown.utils';
import '@/core/utils/sha256.utils';
import '@/core/utils/shared-clock.utils';
import '@/core/utils/shared-media-query.utils';
import '@/core/utils/sheet.utils';
import '@/core/utils/tap-slop.utils';
import '@/core/utils/weekdays.utils';
import '@/features/alerts/domain/alerts-queue.utils';
import '@/features/alerts/domain/alerts.utils';
import '@/features/alerts/domain/updates.utils';
import '@/features/ambient/domain/ambient-names.utils';
import '@/features/ambient/domain/vacuum-report.utils';
import '@/features/anomaly/domain/anomaly-live.utils';
import '@/features/anomaly/domain/anomaly-prefs.utils';
import '@/features/anomaly/domain/anomaly-rules.utils';
import '@/features/anomaly/domain/anomaly-stats.utils';
import '@/features/anomaly/domain/anomaly-text.utils';
import '@/features/anomaly/domain/anomaly-wire.utils';
import '@/features/anomaly/domain/anomaly.model';
import '@/features/appliances/domain/curtain-automation.model';
import '@/features/appliances/domain/curtain.utils';
import '@/features/appliances/domain/pressure-history.utils';
import '@/features/appliances/domain/pressure-prefs.utils';
import '@/features/appliances/domain/pressure-trend.utils';
import '@/features/automations/domain/automation.model';
import '@/features/calendar/domain/calendar-input.utils';
import '@/features/calendar/domain/calendar.errors';
import '@/features/calendar/domain/calendar.utils';
import '@/features/cars/domain/car-import.errors';
import '@/features/cars/domain/car-models.utils';
import '@/features/cars/domain/plate.utils';
import '@/features/catalog/domain/catalog-search.utils';
import '@/features/catalog/domain/swap-curtain.utils';
import '@/features/catalog/domain/swap-light.utils';
import '@/features/daylight/domain/daylight.utils';
import '@/features/devices/application/ha-status.utils';
import '@/features/devices/domain/device-action.utils';
import '@/features/devices/domain/media-image-url.utils';
import '@/features/devices/domain/media.utils';
import '@/features/devices/domain/security-look.utils';
import '@/features/devices/domain/sensors.utils';
import '@/features/devices/domain/service-actions.utils';
import '@/features/energy/domain/energy-car.utils';
import '@/features/energy/domain/energy-layout.utils';
import '@/features/floor-photo/domain/floor-photo-pixels.utils';
import '@/features/floor-photo/domain/plan-floor-photo-file.utils';
import '@/features/garden/domain/line-draw.utils';
import '@/features/garden/domain/line-kinds.utils';
import '@/features/garden/domain/texture-painters.utils';
import '@/features/health/domain/health-discovery.utils';
import '@/features/health/domain/health-settings.model';
import '@/features/health/domain/health-summary.utils';
import '@/features/homes/application/use-home-id';
import '@/features/live/domain/heatmap-palette.utils';
import '@/features/live/domain/stats.utils';
import '@/features/map/domain/zones.utils';
import '@/features/measure/domain/measure.utils';
import '@/features/models/domain/model-credits.utils';
import '@/features/models/domain/model-interior.utils';
import '@/features/models/domain/model-skin-looks.utils';
import '@/features/models/domain/model-source-info.utils';
import '@/features/occupancy/domain/occupancy-field.utils';
import '@/features/occupancy/domain/occupancy.model';
import '@/features/plan-editor/domain/annotation-tools.utils';
import '@/features/plan-editor/presentation/inspector-shared';
import '@/features/plan-editor/presentation/opening-thumb';
import '@/features/plan-editor/presentation/opening-thumb-doors';
import '@/features/plan-editor/presentation/opening-thumb-parts';
import '@/features/plan-editor/presentation/opening-thumb-windows';
import '@/features/plans/domain/hallway-features.utils';
import '@/features/plans/domain/hallway-look.utils';
import '@/features/plans/domain/openings.utils';
import '@/features/plans/domain/plan-file.utils';
import '@/features/plans/domain/plan-materials-file.utils';
import '@/features/plans/domain/plan-thumb.utils';
import '@/features/plans/domain/plan-trace-file.utils';
import '@/features/plans/domain/room-isolate.utils';
import '@/features/polyhaven/domain/polyhaven-material.utils';
import '@/features/polyhaven/domain/polyhaven-resource.utils';
import '@/features/polyhaven/domain/polyhaven.errors';
import '@/features/polyhaven/presentation/polyhaven-lazy';
import '@/features/racks/domain/rack-door.utils';
import '@/features/racks/domain/rack-reading.utils';
import '@/features/racks/domain/rack-readout.utils';
import '@/features/racks/domain/rack-service-ops.utils';
import '@/features/racks/domain/rack-service.utils';
import '@/features/racks/presentation/rack-field';
import '@/features/replay/domain/timeline.utils';
import '@/features/routines/domain/routines-actions.utils';
import '@/features/routines/domain/routines-cluster.utils';
import '@/features/routines/domain/routines-covered.utils';
import '@/features/routines/domain/routines-idle.utils';
import '@/features/routines/domain/routines-prefs.utils';
import '@/features/routines/domain/routines-sun.utils';
import '@/features/routines/domain/routines-time.utils';
import '@/features/routines/domain/routines-wire.utils';
import '@/features/scene3d/domain/camera-yaw.utils';
import '@/features/scene3d/domain/exploded.utils';
import '@/features/scene3d/domain/screen-lod.utils';
import '@/features/scene3d/domain/wall-camera.utils';
import '@/features/scene3d/presentation/gl-status';
import '@/features/scenes/domain/scene-restore.utils';
import '@/features/scenes/presentation/scene-icons';
import '@/features/site/domain/site-geom.utils';
import '@/features/site/domain/site-mesh-base.utils';
import '@/features/site/domain/site-mesh-ground.utils';
import '@/features/site/presentation/site-bits';
import '@/features/sky/domain/live-sky.utils';
import '@/features/sky/domain/moon.utils';
import '@/features/sky/domain/sky-settings.model';
import '@/features/sky/domain/sky.utils';
import '@/features/time-machine/application/abortable.utils';
import '@/features/time-machine/application/overlay-layer.registry';
import '@/features/time-machine/domain/events.model';
import '@/features/time-machine/domain/series.model';
import '@/features/trace/domain/trace-detect.utils';
import '@/features/trace/domain/trace-geom.utils';
import '@/features/trace/domain/trace-upload.utils';
import '@/features/twin-sync/domain/twin-registry.model';
import '@/features/utilities-layers/domain/circuits.utils';
import '@/features/utilities-layers/domain/network.utils';
import '@/features/utilities-layers/domain/wifi-model.utils';
import '@/features/vegetation/domain/season-year.utils';
import '@/features/walkthrough/domain/walk-move.utils';
import '@/features/weather/domain/wind.utils';
import {
  ArrowClockwise,
  ArrowCounterClockwise,
  ArrowDown,
  ArrowLeft,
  ArrowLineDown,
  ArrowLineUp,
  ArrowRight,
  ArrowSquareOut,
  ArrowUp,
  ArrowUpRight,
  ArrowsClockwise,
  BatteryCharging,
  BatteryLow,
  BatteryMedium,
  Bell,
  Broom,
  Buildings,
  Car,
  CarSimple,
  CaretDown,
  CaretLeft,
  CaretRight,
  CaretUp,
  Check,
  Circle,
  Clock,
  Cloud,
  CloudRain,
  Confetti,
  Copy,
  CornersOut,
  Crosshair,
  Cube,
  Database,
  DesktopTower,
  Door,
  DoorOpen,
  Drop,
  Eye,
  Fan,
  FileArrowUp,
  FilmSlate,
  Flame,
  ForkKnife,
  Gauge,
  Gear,
  GearSix,
  HandGrabbing,
  House,
  HouseLine,
  Image,
  Key,
  Leaf,
  Lightbulb,
  LightbulbFilament,
  Lightning,
  LinkBreak,
  Lock,
  LockSimple,
  LockSimpleOpen,
  MagicWand,
  MagnifyingGlass,
  MapPin,
  Microphone,
  Minus,
  Moon,
  MoonStars,
  Mountains,
  MusicNotes,
  Package,
  Pause,
  PencilSimple,
  PersonSimple,
  PersonSimpleBike,
  PersonSimpleRun,
  PersonSimpleWalk,
  Play,
  Plug,
  Plugs,
  PlugsConnected,
  Plus,
  Power,
  Rows,
  Ruler,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Snowflake,
  Sparkle,
  SpeakerHigh,
  SquaresFour,
  Star,
  Stop,
  Sun,
  SunHorizon,
  Thermometer,
  Trash,
  Tree,
  UploadSimple,
  Users,
  Warning,
  WarningCircle,
  WashingMachine,
  Waves,
  WifiHigh,
  Wind,
  Wrench,
  X,
} from '@phosphor-icons/react';

/** Kept referenced so the icons are not dropped as unused. */
export const SHARED_ICONS = [
  ArrowClockwise,
  ArrowCounterClockwise,
  ArrowDown,
  ArrowLeft,
  ArrowLineDown,
  ArrowLineUp,
  ArrowRight,
  ArrowSquareOut,
  ArrowUp,
  ArrowUpRight,
  ArrowsClockwise,
  BatteryCharging,
  BatteryLow,
  BatteryMedium,
  Bell,
  Broom,
  Buildings,
  Car,
  CarSimple,
  CaretDown,
  CaretLeft,
  CaretRight,
  CaretUp,
  Check,
  Circle,
  Clock,
  Cloud,
  CloudRain,
  Confetti,
  Copy,
  CornersOut,
  Crosshair,
  Cube,
  Database,
  DesktopTower,
  Door,
  DoorOpen,
  Drop,
  Eye,
  Fan,
  FileArrowUp,
  FilmSlate,
  Flame,
  ForkKnife,
  Gauge,
  Gear,
  GearSix,
  HandGrabbing,
  House,
  HouseLine,
  Image,
  Key,
  Leaf,
  Lightbulb,
  LightbulbFilament,
  Lightning,
  LinkBreak,
  Lock,
  LockSimple,
  LockSimpleOpen,
  MagicWand,
  MagnifyingGlass,
  MapPin,
  Microphone,
  Minus,
  Moon,
  MoonStars,
  Mountains,
  MusicNotes,
  Package,
  Pause,
  PencilSimple,
  PersonSimple,
  PersonSimpleBike,
  PersonSimpleRun,
  PersonSimpleWalk,
  Play,
  Plug,
  Plugs,
  PlugsConnected,
  Plus,
  Power,
  Rows,
  Ruler,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Snowflake,
  Sparkle,
  SpeakerHigh,
  SquaresFour,
  Star,
  Stop,
  Sun,
  SunHorizon,
  Thermometer,
  Trash,
  Tree,
  UploadSimple,
  Users,
  Warning,
  WarningCircle,
  WashingMachine,
  Waves,
  WifiHigh,
  Wind,
  Wrench,
  X,
];
