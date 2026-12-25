// The feature list: names and one line each. Used by status.mjs (the table in docs/architecture.md).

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
  tools:
    'The tool registry: the Tools sheet, mode bar pins and the command palette share one list of tools.',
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
  'time-machine':
    'The overlay layer registry, the history series and event feed, the layers panel.',
  occupancy:
    'Who is where: fused presence, radar and phone signals, figures, privacy and radar calibration.',
  presence: 'People as avatars on the plan.',
  health:
    'Health of the people in the home: Apple Health and other health sensors found by name, rings, trends, sleep, privacy.',
  alerts: 'Alarm focus, banners and beeps.',
  ambient: 'Ambient life: vacuum map and drive, pets, critters, smoke.',
  guests: 'Guest links, guest view and the guest API.',
  sharing: 'Sharing plans and packs: export, import, preview.',
  backup:
    'Export everything and Import everything: one zip with plans, pieces, models, pictures, mobile dashboards and preferences.',
  homes: 'Several Home Assistant homes: connections, home switcher, home names.',
  walkthrough: 'Walking through the home in first person.',
  measure: 'Measuring on the plan.',
  trace: 'Tracing a floor plan from an image.',
  'floor-import':
    'Floor plan import: DXF, SVG, GeoJSON and RoomPlan drawings, preview, snapping and north.',
  daylight: 'Daylight study: sun path, rays, preview.',
  'floor-photo': 'Making a floor from a photo.',
  calendar: 'The calendar panel and its events.',
  advisor: 'The energy advisor: prices, forecast, reminders.',
  anomaly: 'Home health: unusual behaviour found in history.',
  maintenance: 'Maintenance board and reminders.',
  arrival: 'The arrival scene: lights and sounds when you come home.',
  utilities: 'Utility lines (water, power, gas) and shut-off safety.',
  'utilities-layers':
    'The Electrical, Water, Network and Wi-Fi overlay layers: circuits, leak drill-down, cables and signal survey.',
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
