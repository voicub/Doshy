// The feature inventory: names, one line each, and the filename rules that assign a legacy file to a feature.
// Used by feature-map.mjs (draft map), status.mjs (progress) and documented in docs/architecture.md.
// Rules run on the kebab-cased path under src/ ("lib/mobile-cards", "components/ui/mobile-config-editor"), first match wins.

export const FEATURES = {
  plans:
    'Plan document model, geometry, levels, rooms, walls, openings, starter plan, saved plans and their versions.',
  'plan-editor':
    'The 2D editor and the 3D edit overlay: tools, gestures, selection, inspector panels, annotations.',
  scene3d:
    'The react-three-fiber scene: meshes, camera, lighting, post effects, roofs, walls, shells.',
  catalog: 'Furniture, decor and kit catalog, catalog search and drawer, custom catalog items.',
  cars: 'Procedural cars: designs, builder, models, paint, energy ring.',
  vegetation: 'Plants, trees, lawns, foliage atlases and the seasons.',
  garden: 'Garden elements: fences, gates, lights, play kits, studio garden, railings, lines.',
  site: 'The surroundings: buildings, terrain, tiles, city, photo, OSM and Overture data.',
  sky: 'Real sky: sun, moon, stars, planets, ISS, sky gradient and chart.',
  weather: 'Forecast, wind, rain and the weather presentation.',
  live: 'The Live view: layers, live bar, live data, heat map, statistics.',
  devices:
    'Home Assistant devices as plan items: device cards, entity browser and pickers, the everything panel.',
  scenes: 'Scenes and the scene editor.',
  automations: 'Creating Home Assistant automations from the plan.',
  routines: 'The routine finder: habits found in history and their recipes.',
  assist: 'Assist voice and text conversation.',
  commands: 'The command box and the command palette.',
  energy: 'Energy flow, energy insights and sources.',
  replay: 'History replay and the timeline.',
  presence: 'People as avatars on the plan.',
  alerts: 'Alarm focus, banners and beeps.',
  ambient: 'Ambient life: vacuum map and drive, pets, critters, smoke.',
  guests: 'Guest links, guest view and the guest API.',
  sharing: 'Sharing plans and packs: export, import, preview.',
  homes: 'Several Home Assistant homes: connections, home switcher, home names.',
  walkthrough: 'Walking through the home in first person.',
  measure: 'Measuring on the plan.',
  trace: 'Tracing a floor plan from an image.',
  daylight: 'Daylight study: sun path, rays, preview.',
  'floor-photo': 'Making a floor from a photo.',
  calendar: 'The calendar panel and its events.',
  advisor: 'The energy advisor: prices, forecast, reminders.',
  anomaly: 'Home health: unusual behaviour found in history.',
  maintenance: 'Maintenance board and reminders.',
  arrival: 'The arrival scene: lights and sounds when you come home.',
  utilities: 'Utility lines (water, power, gas) and shut-off safety.',
  appliances: 'Appliance cards: curtains, laundry (washdata), pressure.',
  'mdi-icons': 'The Material Design icon library.',
  polyhaven: 'Poly Haven: HDRI, materials and models.',
  offline: 'Offline worker, offline chip and cache.',
  'wall-display': 'Wall display, kiosk and embed shells.',
  mobile: 'Mobile dashboards: model, cards, templates, viewer and configurator.',
  map: 'Zones and persons map.',
  models: 'Imported 3D models: search, import, library, rank.',
  snapshots: 'Snapshots, images and turntable video.',
};

const R = (feature, rx, note) => ({ feature, rx, note });

/** Ordered rules. `confidence` high = a precise rule, medium = a broad directory rule. */
export const RULES = [
  // composition components: where features meet (src/app/_shell)
  R(
    'shell',
    /^components\/(dashboard|dashboard-panels|scene3-d|app-root|crash-screen|theme-class|viewport-class|lite-class|embed-class|lazy-panels|use-dashboard-effects|use-device-cards|use-left-panel|inspector|edit-strip|open-room|top-down|kiosk-touch|editor2-d|screensaver|wall-display|offline-client)$/,
  ),
  R('shell', /^app\/(error|global-error|page|layout|manifest)$/),
  // routes that serve one feature
  R('mobile', /^(app\/m\/|app\/api\/db\/mobile|app\/api\/index\/)/),
  R('map', /^app\/api\/ha\/(zones|persons)\//),
  R('weather', /^app\/api\/ha\/weather\//),
  R('sky', /^app\/api\/sky\//),
  R('advisor', /^app\/api\/advisor\//),
  R('appliances', /^app\/api\/automation\/curtains\//),
  R('guests', /^app\/(api\/(guest|db\/guest-links)|view)\//),
  R('homes', /^app\/api\/db\/connections\//),
  R('plans', /^app\/api\/db\/(dashboards|backup)\//),
  R('calendar', /^app\/api\/(db\/events|ha\/calendar)\//),
  R('models', /^app\/api\/(models|db\/resources)\//),
  R('polyhaven', /^app\/api\/polyhaven\//),
  R('mdi-icons', /^app\/api\/icons\//),
  R('site', /^app\/api\/site\//),
  R('anomaly', /^app\/api\/ha\/anomalies\//),
  R('routines', /^app\/api\/ha\/routines\//),
  R('replay', /^app\/api\/ha\/history\//),
  R('assist', /^app\/api\/ha\/assist\//),
  R('automations', /^app\/api\/ha\/automation\//),
  R('scenes', /^app\/api\/ha\/scene\//),
  R('energy', /^app\/api\/ha\/energy-prefs\//),
  R('alerts', /^app\/api\/ha\/notifications\//),
  R('devices', /^app\/api\/ha\/(camera|media-image|toggle|service|areas|states)\//),
  // whole directories
  R('mobile', /^components\/mobile\//),
  R(
    'plan-editor',
    /^components\/(plan\/(?!measure|trace|utility|site|daylight)|inspector\/|scene\/edit\/)/,
  ),
  R('measure', /^components\/plan\/measure/),
  R('trace', /^components\/plan\/trace/),
  R('utilities', /^components\/plan\/utility/),
  R('site', /^components\/(plan\/site|scene\/site\/)/),
  R('daylight', /^components\/plan\/daylight/),
  R('walkthrough', /^components\/scene\/walk\//),
  R('vegetation', /^components\/scene\/(season\/|foliage|use-wet)/),
  R('wall-display', /^components\/wall\//),
  R('catalog', /^lib\/(decor|animals)\//),
  R('garden', /^lib\/garden\//),
  R('live', /^components\/ui\/stats\//),
  // lib and components by name
  R('mobile', /^(lib\/(db\/)?mobile|components\/ui\/mobile)/),
  R('map', /^(lib\/(map|zones)|lib\/server\/ha-(map|persons|zones)|components\/ui\/map)/),
  R(
    'weather',
    /^(lib\/(weather|wind)|lib\/server\/weather|components\/ui\/rain|components\/scene\/(weather|cloud-shadows))/,
  ),
  R(
    'sky',
    /^(lib|components\/ui|components\/scene)\/([a-z-]+\/)?(sky|night-sky|nightsky|stars?|star-data|moon|planets|iss|real-sky|compact-sky|use-sky)(-|$)/,
  ),
  R('sky', /^lib\/server\/iss/),
  R(
    'polyhaven',
    /^(lib\/(server\/)?polyhaven|components\/ui\/(poly-haven|hdri-picker)|components\/scene\/hdri|components\/ui\/material-browse|lib\/(pbr|material))/,
  ),
  R('models', /^lib\/model-/),
  R(
    'mdi-icons',
    /^(lib\/(mdi|server\/mdi)|components\/ui\/(mdi|icon-settings)|components\/inspector\/(mdi|icon))/,
  ),
  R(
    'cars',
    /^(lib\/(car|cars)|components\/(car|scene\/car|inspector\/car)|components\/ui\/(car|use-car)|components\/use-car)/,
  ),
  R(
    'catalog',
    /^(lib\/(catalog|custom-|fit-catalog|templates|additions|piece|part|plate|everything-client)|components\/(catalog|piece|part-panel|inspector\/(plate|furniture)|scene\/(plate|item-parts|part-))|components\/ui\/(pack-thumb|plan-look))/,
  ),
  R('vegetation', /^(lib\/(veg|canopy|season|foliage)|components\/scene\/(season|foliage))/),
  R(
    'garden',
    /^(lib\/(fences|gates)|components\/scene\/(fence|garden|ground)|components\/inspector\/(ground|railing)|lib\/ground)/,
  ),
  R(
    'site',
    /^(lib\/(site|geo|mvt|pmtiles|png-terrarium|road-geo)|components\/(ui\/site|scene\/(site|road)))/,
  ),
  R(
    'daylight',
    /^(lib\/daylight|components\/ui\/daylight|components\/scene\/(godrays|shafts|sun-heat))/,
  ),
  R('presence', /^(lib\/presence|components\/(ui\/(people|presence)|scene\/presence))/),
  R(
    'live',
    /^(lib\/(live|use-live|heatmap|stats|flows)|components\/(ui\/(live|heat|stats|status|telemetry)|scene\/(live|heat|flows|sensor-fx)))/,
  ),
  R(
    'energy',
    /^(lib\/(energy|use-energy)|components\/(ui\/(energy|compact-strip)|scene\/(energy|car-ev)))/,
  ),
  R(
    'replay',
    /^(lib\/(replay|timeline|history)|components\/ui\/(timeline|recording)|lib\/server\/replay)/,
  ),
  R('alerts', /^(lib\/alerts|components\/(ui\/(alert|inbox|notifications)|scene\/alert))/),
  R(
    'ambient',
    /^(lib\/(ambient|vacuum|critter)|components\/(ui\/vacuum|scene\/(ambient|vacuum|critter|dust|stream)|inspector\/critter))/,
  ),
  R('guests', /^(lib\/(guest|server\/guest)|components\/ui\/guest)/),
  R('sharing', /^(lib\/(piece-share|snapshot-bridge)|components\/ui\/(share|pack|sharing))/),
  R(
    'snapshots',
    /^(lib\/snapshot|components\/(ui\/(snapshot|video-page|turntable)|scene\/snapshot))/,
  ),
  R('homes', /^(lib\/(homes|home-|server\/ha-home)|components\/ui\/(home-(form|pick|row)|homes))/),
  R('walkthrough', /^(lib\/walk|components\/ui\/walk)/),
  R('measure', /^(lib\/measure|components\/ui\/measure)/),
  R('trace', /^lib\/trace/),
  R(
    'floor-photo',
    /^(lib\/(floor-photo|plan-floor-photo)|components\/(ui\/floor-photo|inspector\/floor-photo|scene\/(floor-photo|use-floor-photo)))/,
  ),
  R('calendar', /^(lib\/calendar|components\/ui\/calendar)/),
  R('advisor', /^(lib\/(advisor|server\/advisor)|components\/ui\/advisor)/),
  R('anomaly', /^(lib\/(anomaly|server\/anomaly)|components\/ui\/(home-health|health-ui))/),
  R('maintenance', /^(lib\/maintenance|components\/(ui\/maintenance|scene\/maintenance))/),
  R('arrival', /^(lib\/arrival|components\/ui\/arrival|lib\/automations-arrival)/),
  R('utilities', /^(lib\/utilities|components\/ui\/utility|components\/scene\/pipes)/),
  R(
    'appliances',
    /^(lib\/(curtain|pressure|washdata|climate|server\/curtain)|components\/(ui\/(curtain|pressure|wash|climate)|inspector\/(curtain|wash)|scene\/(wash|barometer)))/,
  ),
  R('routines', /^(lib\/(routines|server\/routine)|components\/ui\/routines?)/),
  R('assist', /^(lib\/(assist|server\/ha-assist)|components\/ui\/(assist|command-assist|voice))/),
  R(
    'commands',
    /^(lib\/command|components\/ui\/(command|palette|(plan|scene|share|walk|theme)-commands|compact-menu))/,
  ),
  R(
    'scenes',
    /^(lib\/(scene-(api|devices|restore|run|templates)|scenes)|components\/ui\/(scene|pinned-scenes))/,
  ),
  R('automations', /^(lib\/(automation|server\/ha-automation)|components\/ui\/automation)/),
  R(
    'devices',
    /^(lib\/(device|entity-suggest|room-devices|media|plex|running|sensors|security-look|camera-proxy|server\/ha-(states|attributes|batch))|components\/(ui\/(device|entity|room-devices|everything|dock|service|domain-icon|media|mini-player|plex|use-plex|camera|laundry|status-chips)|scene\/(item|use-item)))/,
  ),
  R(
    'wall-display',
    /^(lib\/(wall|embed)|components\/(wall\/|kiosk|embed)|components\/ui\/(letterbox|wall-settings|lite))/,
  ),
  R(
    'offline',
    /^(lib\/(offline|sw-rules)|components\/(offline|ui\/(offline|clear-offline|update|updates)))/,
  ),
  R(
    'plan-editor',
    /^(lib\/(annotation|edit-|gizmo|line-|lines|plan-ops|paint|place|pick|snap|rotation|fit-|plate-draw)|components\/(editor|top-down|edit-strip|inspector|plan\/|ui\/(plan-(ui|io)|numfield|num-field|compact)))/,
  ),
  R('sky', /^components\/ui\/atmosphere/),
  R('homes', /^lib\/use-home-id/),
  R('polyhaven', /^components\/ui\/material-file-io/),
  R('plan-editor', /^(components\/ui\/opening|lib\/blueprint)/),
  R('scene3d', /^lib\/(camera-fov|camera-yaw|declutter|occlusion)/),
  R(
    'plans',
    /^(lib\/(plan|active-plan|starter-plan|levels|rooms?|walls?|openings|stairs|roof|voids|holed-slab|hallway|pillars|shell|types|design|db\/(plans|dashboards|plan-doc))|components\/ui\/(plan|new-plan|level|room))/,
  ),
  R('scene3d', /^components\/scene\//),
];

/** Doc file stem to feature, used as a second signal (files a doc names in backticks). */
export const DOC_FEATURE = {
  advisor: 'advisor',
  alerts: 'alerts',
  'ambient-life': 'ambient',
  arrival: 'arrival',
  assist: 'assist',
  'cars-design': 'cars',
  curtains: 'appliances',
  'cut-away': 'scene3d',
  'design-tools': 'plan-editor',
  'floor-photo': 'floor-photo',
  'garden-lines': 'garden',
  'god-rays': 'daylight',
  'home-health': 'anomaly',
  insights: 'energy',
  'live-life': 'live',
  'live-sky': 'sky',
  maintenance: 'maintenance',
  map: 'map',
  'mdi-icons': 'mdi-icons',
  mobile: 'mobile',
  'multi-home': 'homes',
  'multi-plan-design': 'plans',
  'night-sky': 'sky',
  'night-sky-data': 'sky',
  offline: 'offline',
  plans: 'plans',
  polyhaven: 'polyhaven',
  presence: 'presence',
  pressure: 'appliances',
  routines: 'routines',
  scenes: 'scenes',
  seasons: 'vegetation',
  sharing: 'sharing',
  site: 'site',
  'site-data': 'site',
  'studio-garden': 'garden',
  utilities: 'utilities',
  walkthrough: 'walkthrough',
  'wall-display': 'wall-display',
  washdata: 'appliances',
  weather: 'weather',
};

/** Cross-cutting code: it moves to src/core, not to a feature. `kind` picks the folder (services, lib, components/ui). */
export const CORE_RULES = [
  {
    kind: 'services/home-assistant',
    rx: /^(lib\/ha($|-)|lib\/server\/ha-(call|probe|url|states-reply)|lib\/server\/secret-box)/,
  },
  { kind: 'services/db', rx: /^(lib\/db\/|lib\/db-)/ },
  {
    kind: 'services',
    rx: /^(lib\/server\/|lib\/(request-timeout|single-flight|states-merge|sync-status))/,
  },
  {
    kind: 'lib',
    rx: /^lib\/(theme|use-theme-colors|quality|viewport|use-vp|vp-attrs|display|guards|math-util|uid|sha256|idle|keyboard|scroll-parent|tap-slop|tip-placement|view-inset|wake-lock|dispose-later|persist-stable|local-copy|safe-markdown|sheet|frame-|charts?$|chart-colors|palette|weekdays|light($|-)|lighting-store|geometry|everything$)/,
  },
  {
    kind: 'components/ui',
    rx: /^components\/ui\/(hud-panel|sheet|mono-label|segmented|sparkline|tip-layer|brand|compass-hud|num-field|data-bits|use-(dismiss|restore-focus|swipe-close|popup-menu|hotkeys|echo-text|colour-drag|report-inset|day-result|item-icon)|hud-slots|is-typing-target|save-blob|rows-ctx|display|graphics|theme|chrome-ui|compact-(chrome|link|panels)|live-number|update-toast|shortcuts-overlay|data-panel|data-sections|use-data-panel|file-io)/,
  },
  { kind: 'app', rx: /^app\/([a-z-]+|api\/db\/(info|settings)\/route)$/ },
  { kind: 'lib', rx: /^(components\/use-now|lib\/sync-status)/ },
  { kind: 'components/ui', rx: /^components\/ui\/sync-status/ },
];

/**
 * The migration plan. Wave 0 is the pilot. A wave's agents work on disjoint feature sets in parallel; a feature moves after the
 * features it depends on have published their domain contract (see "depends on" in the inventory table).
 */
export const WAVES = [
  { wave: 0, name: 'Pilot (done)', agents: [['mobile'], ['map'], ['weather']] },
  {
    wave: 1,
    name: 'Kernel and providers: what everything else imports',
    agents: [
      ['plans'],
      ['homes', 'offline', 'mdi-icons'],
      ['devices'],
      ['catalog'],
      ['sky', 'polyhaven'],
      ['site'],
      ['models'],
    ],
  },
  {
    wave: 2,
    name: 'Editing and the scene',
    agents: [
      ['plan-editor (2D tools, inspector panels, lib edit helpers)'],
      ['plan-editor (3D edit overlay: components/scene/edit)'],
      ['scene3d'],
      ['cars'],
      ['vegetation'],
      ['garden'],
      ['measure', 'trace', 'floor-photo'],
    ],
  },
  {
    wave: 3,
    name: 'Live data and home logic',
    agents: [
      ['live', 'replay'],
      ['energy', 'advisor'],
      ['appliances'],
      ['alerts', 'anomaly', 'maintenance'],
      ['routines', 'scenes', 'automations', 'assist'],
      ['presence', 'ambient'],
      ['walkthrough', 'daylight', 'utilities'],
    ],
  },
  {
    wave: 4,
    name: 'Surfaces and shells',
    agents: [
      ['commands', 'arrival'],
      ['guests', 'sharing', 'snapshots'],
      ['wall-display', 'calendar'],
      ['shell: Dashboard, Scene3D, AppRoot, panels'],
      ['core leftovers: panels that compose features, theme and display settings UI'],
      ['routes sweep: every src/app/api route thin, remove http.api'],
    ],
  },
  {
    wave: 5,
    name: 'Close-out',
    agents: [
      [
        'delete src/lib and src/components, legacy-imports to error, ratchet coverage, docs, then Cypress',
      ],
    ],
  },
];

/** The shared files several features touch, with who decides. File is a legacy path; the owner moves it in the wave of its feature. */
export const HOTSPOTS = {
  'src/features/plans/application/plans.store.ts': [
    'plans',
    'W1',
    'The one zustand store of the plan document and the editor. Moves to plans/application/plans.store.ts and is the only application file other features may import (shared kernel, allowlisted in arch/imports). Split slices only inside plans; consumers use selectors, never reach for fields another feature owns.',
  ],
  'src/features/plans/domain/plan.model.ts': [
    'plans',
    'W1',
    'Plan, Room, Item, Wall types: becomes plans/domain/plan.model.ts. Other features import it freely (domain contract). A type only one feature uses moves to that feature; never add feature fields here, add them next to the feature and read them with a default (saved plans must keep loading).',
  ],
  'src/features/plans/domain/levels.utils.ts': ['plans', 'W1', 'Level maths: plans/domain.'],
  'src/features/plans/domain/geometry.utils.ts': [
    'plans',
    'W1',
    'Wall and room geometry: plans/domain (the site feature keeps its own geo helpers).',
  ],
  'src/features/devices/domain/ha-state.model.ts': [
    'devices',
    'W1',
    'Browser side Home Assistant types and calls (HAState, fetchStates, toggle, callService). HAState becomes devices/domain/ha-state.model.ts; the calls become devices/data/ha-states.http.repository.ts behind an interface.',
  ],
  'src/core/services/home-assistant/ha-home.utils.ts': [
    'homes',
    'W1',
    'The home the browser is looking at, and haFetch which adds its header. core defines the port (IHomeScope) and haFetch, currentHome, onHomeChange, pinHome in src/core/services/home-assistant/ha-home.utils.ts, homes binds the adapter (home-scope.service.ts) and the composition root hands it over with bindHomeScope; features keep calling haFetch.',
  ],
  'src/features/plans/application/plan-sync.service.ts': [
    'plans',
    'W1',
    'The plan sync engine (764 lines): split into plans/data/plans.http.repository.ts (calls), plans/application/plan-sync.store.ts (state machine) and domain merge utils (dbMerge). The other dbApi/dbStash helpers go with it.',
  ],
  'src/features/catalog/domain/catalog.utils.ts': [
    'catalog',
    'W1',
    'The catalog registry and kind ids: kind ids and sizes never change (golden test).',
  ],
  'src/features/polyhaven/domain/materials.utils.ts': [
    'polyhaven',
    'W1',
    'Floor and wall material definitions used by plans, scene and inspectors: polyhaven/domain.',
  ],
  'src/features/sky/domain/sky.utils.ts': [
    'sky',
    'W1',
    'Sun position and sky colours: sky/domain, imported by scene, vegetation, daylight.',
  ],
  'src/app/_shell/dashboard.tsx': [
    'shell',
    'W4',
    'Composes every HUD panel. Lives in src/app/_shell; each feature exports ONE presentation entry (a Panel or Host component) and the shell places it in a slot of components/ui/hudSlots.css. A feature never edits Dashboard.tsx beyond its own slot line, and never imports another feature to fill a slot.',
  ],
  'src/app/_shell/scene-3d.tsx': [
    'shell',
    'W4',
    'Composes the 3D scene children of ten features (scene3d owns the canvas, camera and quality, each feature exports its scene part). Same rule as Dashboard.tsx.',
  ],
  'src/components/scene/DeclutterLayer.tsx': [
    'scene3d',
    'W2',
    '598 lines used by ten features: split in W2 by the scene3d agent into one layer per concern.',
  ],
  'src/core/hooks/use-reduced-motion.ts': [
    'scene3d',
    'W2',
    'Easing helpers for the scene: scene3d presentation utils.',
  ],
  'src/app/_shell/lazy-panels.tsx': [
    'shell',
    'W4',
    'Lazy imports of every panel: stays in the shell.',
  ],
  'src/features/replay/application/replay.store.ts': [
    'replay',
    'W3',
    'History replay state: other features read the replay mode through IReplayState in replay/domain (replayGate).',
  ],
};

/**
 * Candidates for src/core that stayed in the legacy folders because they import a feature or legacy code today. The wave 4 core
 * agent moves them once the thing they depend on has published a contract (or moves the piece they need into core).
 */
export const CORE_LEFTOVERS = [
  [
    'src/core/components/ui/sheet.tsx (+sheet.css)',
    'bottom sheet primitive; reads the safe-area insets store of the 3D edit overlay (plan-editor)',
  ],
  ['src/core/components/ui/sparkline.tsx', 'tiny chart; fetches history through live/stats'],
  [
    'src/features/plan-editor/application/use-colour-drag.ts, useReportInset.ts',
    'hooks bound to the plan store and the insets store',
  ],
  [
    'src/features/mobile/domain/charts.utils.ts, palette.ts, localCopy.ts',
    'chart helpers re-export live/stats; palette needs the floor materials (polyhaven); localCopy parses the embed query (wall-display)',
  ],
  [
    'src/core/services/bounded-disk-cache.service.ts',
    'disk cache generic in spirit, imports the eviction plan of the site tiles',
  ],
  [
    'src/core/services/db/info.service.ts',
    'the Data panel numbers: counts plans, resources: moves with plans and models behind a contributor interface',
  ],
  [
    'src/app/_shell/display-panel.tsx, DisplaySettings.tsx, DisplayHost.tsx, DisplayHint.tsx, GraphicsPanel.tsx, GraphicsNotice.tsx (+css)',
    'settings panels that compose the settings of many features: shell (wave 4)',
  ],
  [
    'src/app/_shell/compass-hud.tsx, Brand.tsx, useHotkeys.ts, useDayResult.ts, useItemIcon.ts',
    'compose or read several features: shell or the feature that owns the data',
  ],
  [
    'src/core/lib/quality.store.ts, display.store.ts, display.utils.ts, services/home-assistant/ha-server.utils.ts',
    'already in core but still import legacy modules (god rays knobs, pressure preference, the notify socket type): warnings until those features move',
  ],
];
