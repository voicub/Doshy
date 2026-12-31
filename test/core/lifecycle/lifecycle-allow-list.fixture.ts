// Reviewed exceptions of the lifecycle guard (lifecycle-rule.guard.test.ts). Every entry has a reason; an entry whose file no
// longer matches fails the guard (stale), so the list only shrinks. A reason that starts with `no clear:` marks a setInterval
// whose stop is not a `clearInterval(` call in the same file.

const EFFECT = 'component effect: cleared in the same effect cleanup';
const STOPPED = 'started by a driver effect, cleared by the stop function it returns';

export const INTERVAL_ALLOW: Readonly<Record<string, string>> = {
  'src/app/_shell/wall-display.tsx': EFFECT,
  'src/core/components/ui/num-field.tsx': 'hold to repeat: cleared on release and on unmount',
  'src/core/services/db/connection.utils.ts':
    'no clear: server daily backup check, unref, kept in the connection slot and cleared by closeDb',
  'src/core/utils/shared-clock.utils.ts':
    'one timer per period shared by every subscriber, removed with the last one',
  'src/features/alerts/application/alerts.store.ts': STOPPED,
  'src/features/alerts/presentation/alert-driver.tsx': EFFECT,
  'src/features/anomaly/application/anomaly.store.ts': STOPPED,
  'src/features/appliances/application/use-pressure.ts':
    'no clear: global session barometer tick (skips Eco), shared by alerts, advisor, sky and the 3D barometer',
  'src/features/lovelace/presentation/doshy-base.element.ts':
    'custom element: the every() timers are cleared in disconnectedCallback',
  'src/features/daylight/presentation/daylight-panel.tsx': EFFECT,
  'src/features/guests/application/use-guest-pin.ts': EFFECT,
  'src/features/maintenance/application/maintenance-reminder.service.ts': EFFECT,
  'src/features/mobile/presentation/cards/ticker-card.tsx': EFFECT,
  'src/features/mobile/presentation/mobile-kiosk.tsx': EFFECT,
  'src/features/offline/data/offline-worker.service.ts':
    'hourly update check of the offline worker, cleared by stop()',
  'src/features/offline/presentation/use-connection-notice.ts': EFFECT,
  'src/features/plan-editor/presentation/nudge-pad.tsx': 'press and hold repeat, cleared in stop and on unmount',
  'src/features/racks/application/use-rack-camera.ts': EFFECT,
  'src/features/racks/presentation/rack-leds-mesh.tsx': EFFECT,
  'src/features/replay/application/replay.store.ts':
    'play tick, only while playing: cleared by pause, goLive and close',
  'src/features/scene3d/application/use-frame-watchdog.ts': EFFECT,
  'src/features/snapshots/application/turntable-record.service.ts':
    'stall watch of one recording, cleared in the finally block',
  'src/features/standing-desk/presentation/desk-tip.tsx': EFFECT,
};

export const WORKER_ALLOW: Readonly<Record<string, string>> = {};
export const OBJECT_URL_ALLOW: Readonly<Record<string, string>> = {};

export const OBSERVER_ALLOW: Readonly<Record<string, string>> = {
  'src/features/scene3d/presentation/declutter-markers.registry.ts':
    'one shared ResizeObserver, released by marker unmount and layer unmount',
};

export const LISTENER_ALLOW: Readonly<Record<string, string>> = {
  'src/features/plans/application/plan-sync.service.ts':
    'allowed global: the plan sync engine lives for the page (pagehide, online, visibilitychange), one instance',
};

const LOCALE_ZONES = 'Intl.DateTimeFormat per IANA zone: a handful of zones, bounded by the zones in use';
const CONSTANT = 'a constant empty set, never written';

export const CACHE_ALLOW: Readonly<Record<string, string>> = {
  'src/core/di/container.ts': 'bounded by the number of DI modules',
  'src/core/lib/exploded.store.ts': 'storage fallback where localStorage is absent: a few keys',
  'src/core/lib/guest-mode.utils.ts': 'allowed global: guest state memory of the guest tab',
  'src/core/services/home-assistant/ha-home.utils.ts': 'subscribers of the home change event: removed by their unsubscribe',
  'src/core/utils/shared-clock.utils.ts': 'one entry per period, deleted with the last subscriber',
  'src/features/advisor/domain/advisor-time.utils.ts': LOCALE_ZONES,
  'src/features/ambient/presentation/critter.tsx': 'bounded by the number of critter kinds',
  'src/features/ambient/presentation/stream.tsx': 'bounded by the few particle counts the streams ask for',
  'src/features/cars/domain/cars-design.utils.ts': 'a finite table of the car designs',
  'src/features/cars/presentation/plate-texture.utils.ts': 'reference counted: a texture lives while a plate shows it',
  'src/features/catalog/application/use-split-parts.ts': CONSTANT,
  'src/features/catalog/domain/catalog-items-soft-lying.utils.ts': 'a dedupe set of warnings, bounded by the catalog',
  'src/features/catalog/presentation/item-parts.tsx': CONSTANT,
  'src/features/garden/domain/textures.utils.ts': 'one canvas and texture per texture kind (a dozen), live textures are disposed with their owner',
  'src/features/lovelace/domain/lovelace-misc-clock.utils.ts': LOCALE_ZONES,
  'src/features/mobile/domain/mobile-clock.utils.ts': LOCALE_ZONES,
  'src/features/plan-editor/application/skin-look-thumb.utils.ts': 'bounded by the number of procedural looks (64 px data URLs)',
  'src/features/presence/application/use-presence-view.ts': 'bounded by the number of people',
  'src/features/routines/domain/routines-time.utils.ts': LOCALE_ZONES,
  'src/features/scene3d/domain/pbr.utils.ts': 'one entry per finish and tile size (key rounding), entries marked dead when released',
  'src/features/scene3d/domain/wall-facing.utils.ts': CONSTANT,
  'src/features/scene3d/presentation/declutter-markers.registry.ts': 'markers of the mounted layer: removed on marker unmount',
  'src/features/scene3d/presentation/opening-parts.tsx': 'bounded by the number of bar colours',
  'src/features/scene3d/presentation/use-model-tint.ts': CONSTANT,
  'src/features/vegetation/domain/vegetation.utils.ts': 'bounded by species, variant, lod and level (key space of a few dozen)',
};

/**
 * Stores that are scoped to a panel or screen (or whose big state is released by an owner) and must keep the method that releases their
 * state and resources. The value is the name of the exported function or method.
 */
export const PANEL_STORES: Readonly<Record<string, string>> = {
  'src/features/advisor/application/advisor.store.ts': 'destroyAdvisor',
  'src/features/anomaly/application/anomaly.store.ts': 'destroyAnomaly',
  'src/features/backup/application/backup-ui.store.ts': 'reset',
  'src/features/calendar/application/calendar.store.ts': 'release',
  'src/features/devices/application/use-item-live.ts': 'retainWatts',
  'src/features/floor-import/application/floor-import.store.ts': 'clear',
  'src/features/homes/application/homes.store.ts': 'destroy',
  'src/features/map/application/map.store.ts': 'destroy',
  'src/features/mdi-icons/application/mdi.store.ts': 'destroy',
  'src/features/mobile/application/mobile-dashboards.store.ts': 'destroy',
  'src/features/offline/application/offline-worker.store.ts': 'destroy',
  'src/features/replay/application/replay.store.ts': 'close',
  'src/features/site/application/site-city.store.ts': 'destroy',
  'src/features/site/application/site-external.store.ts': 'resetExternal',
  'src/features/site/application/site.store.ts': 'destroy',
  'src/features/time-machine/application/events.service.ts': 'retainEventsCache',
  'src/features/time-machine/application/history-series.service.ts': 'retainSeriesCache',
  'src/features/twin-sync/application/twin.store.ts': 'destroyTwin',
};
