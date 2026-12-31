// Local ESLint plugin: the rules that encode the architecture (docs/architecture.md). Both rules are errors for all of
// src and test (eslint.config.mjs).
import { areaOf, featureOf, namingProblem, resolveSpecifier } from './naming.mjs';

const toRepoPath = (context) => {
  const file = context.filename.replaceAll('\\', '/');
  const cwd = context.cwd.replaceAll('\\', '/').replace(/\/$/, '');
  return file.startsWith(`${cwd}/`) ? file.slice(cwd.length + 1) : file;
};

/** The plan store is the shared kernel: every feature works on the plan, so every feature may import it (docs/architecture.md, "The shared kernel"). */
const SHARED_KERNEL = new Set([
  // catalog: the owner's own pieces (read and changed by plan files, sharing, the guest view, credits), a piece thumbnail and the 3D drawing of a piece's parts
  'src/features/catalog/application/custom.store',
  'src/features/catalog/presentation/pack-thumb',
  'src/features/catalog/presentation/item-parts',
  // devices: the Home Assistant area list store (areas and entity -> area map) that presence, live, mobile and the plan editor read
  'src/features/devices/application/ha-areas.store',
  // devices: loading, error and retry of the Home Assistant states poll, for every panel that lists devices and must say "waiting" or "could not reach"
  'src/features/devices/application/use-ha-status',
  // plans: the plan store, the plan on screen (id, list, switching) and the small plan controls other surfaces embed
  'src/features/plans/application/plans.store',
  'src/features/plans/application/active-plan.store',
  'src/features/plans/presentation/level-switcher',
  'src/features/plans/presentation/level-view-toggle',
  'src/features/plans/presentation/plan-switcher',
  'src/features/plans/presentation/room-isolate',
  // plans: the room's fan (what its tap switches, and the button the room chip in the scene embeds)
  'src/features/plans/application/use-room-fan',
  'src/features/plans/presentation/room-fan-button',
  // plans: the one line message the plan UI says (homes, mobile) and the plan icon in its colour
  'src/features/plans/application/plan-ui.store',
  // plans: export and import of a plan file (the dock, the plan manager, the catalog drawer, the command box and the edit strip call it)
  'src/features/plans/application/plan-file.service',
  'src/features/plans/presentation/plan-glyph',
  // devices: the icon of a device (the manual, Home Assistant or domain choice) is the same on cards, markers, room rows and the mobile cards
  'src/features/devices/presentation/device-glyph',
  // devices: the icon component of a device kind (marker pins, the icon picker) and the recent watts of a plug (the plug link graph)
  'src/features/devices/presentation/device-icon-components.utils',
  'src/features/devices/application/use-item-live',
  // sky: the live sky (useSky) and the owner's sky choices are read by the scene, vegetation, weather, daylight and the HUD
  'src/features/sky/application/use-sky',
  'src/features/sky/application/sky-settings.store',
  // homes: which Home Assistant is on screen, its names, and the two plan-manager pieces (HomePick, HomesManager) the plans UI embeds
  'src/features/homes/application/homes.store',
  'src/features/homes/application/use-home-id',
  'src/features/homes/presentation/home-pick',
  'src/features/homes/presentation/homes-manager',
  // mdi-icons: the icon drawings every device marker needs, and the glyph that draws them
  'src/features/mdi-icons/application/mdi.store',
  'src/features/mdi-icons/application/use-mdi-icon',
  // mdi-icons: the drawing of a linked item's marker (device glyph, pins, icon picker, wash badge)
  'src/features/mdi-icons/application/use-item-icon',
  'src/features/mdi-icons/presentation/mdi-glyph',
  // site: what the surroundings state (the place and its data) and the two scene switches other features read
  'src/features/site/application/site.store',
  'src/features/site/application/site-align.store',
  'src/features/site/application/site-block.store',
  // site: the road details (markings, pavements) a garden path draws on top of its surface
  'src/features/site/presentation/road-details',
  // garden: the plan's drawing tools (ground areas, paths, fence and lamp lines: stores and plan marks) the 2D editor embeds, the line picker of the catalog drawer, the fence mesh walls draw, the railing style of the furniture inspector
  'src/features/garden/application/ground-tool.store',
  'src/features/garden/application/ground-ui.store',
  'src/features/garden/application/lines-tool.store',
  'src/features/garden/application/lines-ui.store',
  'src/features/garden/presentation/ground-mark',
  'src/features/garden/presentation/lines-draft',
  'src/features/garden/presentation/lamp-marks',
  'src/features/garden/presentation/railing-style',
  'src/features/garden/presentation/fence-mesh',
  'src/features/garden/presentation/catalog-lines',
  // vegetation: the previewed day of the garden's year (the live sky reads it), the preview slider (the sky chart embeds it) and the trees and plants the catalog parts and the site draw
  'src/features/vegetation/application/season-preview.store',
  'src/features/vegetation/presentation/season-preview',
  'src/features/vegetation/presentation/foliage-instances',
  'src/features/vegetation/presentation/foliage-part',
  // weather: rain and snow darken and whiten the surfaces of the scene, the garden and the site roads (a per frame hook)
  'src/features/weather/presentation/use-wet',
  // plan-editor (3D overlay): the catalog cards and drawer set the card being dragged and read the recent kinds; a device's pulse draws the oriented box outline of its piece
  'src/features/plan-editor/application/edit.store',
  'src/features/plan-editor/presentation/edit/outlines',
  // standing-desk: the height section of a sit-stand desk, embedded by the furniture inspector
  'src/features/standing-desk/presentation/desk-options',
  // plan-editor (inspector): the shared controls (Group, ColorPicker, ...) every inspector section is built from, the car sections included
  'src/features/plan-editor/presentation/inspector-shared',
  // plan-editor (inspector): material and colour fields, the material look and the inspector close action the garden panels embed
  'src/features/plan-editor/presentation/material-fields',
  'src/features/plan-editor/presentation/material-look',
  'src/features/plan-editor/application/close-inspector.utils',
  // devices: the entity picker of the Connect panel in the Home Assistant view
  'src/features/devices/presentation/entity-picker',
  // cars: the real-model choices (the catalog drawer and the car inspector read them), the number plate stores the inspector and the 3D scene share, and the car pieces the catalog drawer, card badge and furniture inspector embed
  'src/features/cars/application/car-model.store',
  'src/features/cars/application/plate-edit-state.store',
  'src/features/cars/application/plate-fit.store',
  'src/features/cars/presentation/car-auto',
  'src/features/cars/presentation/car-ev-ring',
  'src/features/cars/presentation/car-credits',
  'src/features/cars/presentation/car-model-finder',
  'src/features/cars/presentation/car-model-mesh',
  'src/features/cars/presentation/car-paint',
  'src/features/cars/presentation/car-real-model',
  'src/features/cars/presentation/plate-fit-panel',
  'src/features/cars/presentation/real-model-badge',
  // scene3d: the label every floating device marker is, the scene's DOM label, the soft-box environment of the car finder preview, the storey the scene part belongs to, the camera facing and room isolation state, the declutter switch and the material look garden surfaces wear
  'src/features/scene3d/presentation/declutter-marker',
  'src/features/scene3d/presentation/scene-html',
  'src/features/scene3d/presentation/studio-env',
  'src/features/scene3d/presentation/box-instances',
  'src/features/scene3d/presentation/batch-scope',
  'src/features/scene3d/presentation/batched-parts',
  'src/features/scene3d/application/use-level',
  'src/features/scene3d/application/facing-state.store',
  'src/features/scene3d/application/iso-state.store',
  'src/features/scene3d/application/declutter-state.store',
  'src/features/scene3d/application/use-material-look',
  // devices: the item the owner focuses (the camera rig frames it)
  'src/features/devices/application/item-focus.store',
  // plan-editor: the plan tool kit measure and trace build on (the dimension line, the marks and pointer hooks of a tool layer, the Wall tool's style new walls take)
  'src/features/plan-editor/presentation/dimensions',
  'src/features/plan-editor/presentation/plan-tool-marks',
  'src/features/plan-editor/application/use-layer-pointer',
  'src/features/plan-editor/application/wall-ui.store',
  // site: the Surroundings panel frame (Block, Switch and its .sp-* styles) the floor plan image panel reuses
  'src/features/site/presentation/site-bits',
  'src/features/site/presentation/site-panel.css',
  // measure: the ruler layer, the wall length labels and switches, the two corner switches' styles, the snap of a tool click and the room label's way round (the plan editor draws them)
  'src/features/measure/presentation/measure-layer',
  'src/features/measure/presentation/measure-labels',
  'src/features/measure/presentation/measure-toggles',
  'src/features/measure/presentation/measure.css',
  'src/features/measure/application/use-measure-snap',
  'src/features/measure/application/use-room-around',
  // trace: the floor plan image under the plan and the snap of a wall to its suggestions
  'src/features/trace/presentation/trace-layer',
  'src/features/trace/application/trace-snap.selectors',
  // floor-import: the preview of an imported drawing and the clicks of its two-point match and north, drawn over the plan
  'src/features/floor-import/presentation/floor-import-layer',
  // floor-photo: the maker dialog (its lazy wrapper) and the room's photo controls (the paint panel and the inspector embed them), the photo look and uv turn of a floor in the 3D scene
  'src/features/floor-photo/presentation/floor-photo-lazy',
  'src/features/floor-photo/presentation/floor-photo-look',
  'src/features/floor-photo/application/use-floor-photo',
  'src/features/floor-photo/application/use-photo-uv',
  // scenes: running a scene (mobile actions and the command box call it), the scene icons, the run toast and the pinned scenes of a room (the mobile app and the room devices embed them)
  'src/features/scenes/application/scenes-run.store',
  'src/features/scenes/presentation/scene-icons',
  'src/features/scenes/presentation/scene-toast',
  'src/features/scenes/presentation/pinned-scenes',
  // automations: the Make it do something button (device cards and link inspectors embed it) and the sheet's open state (scenes, the arrival scene and the command box open it)
  'src/features/automations/presentation/make-it-button',
  'src/features/automations/application/automation-ui.store',
  // arrival: the arrival and departure sheet's open state (the Scenes panel opens it; the palette row lives in arrival's own provider)
  'src/features/arrival/application/arrival-ui.store',
  // automations: the builder with a seeded draft (the advisor card turns a tip into an automation)
  'src/features/automations/presentation/seeded-automation-builder',
  // automations: the sheet's styles (am-preview, am-confirm, am-field) that the routine card's confirmation reuses
  'src/features/automations/presentation/automation.css',
  // routines: the routines chip other panels embed and the panel's open state (the dock, the palette and other panels ask for it)
  'src/features/routines/presentation/routines-chip',
  'src/features/routines/application/routines-ui.store',
  // presence: who shows up in the home and how (the map, the mobile cards and the live bar read it), the People sheet switch and its styles (the live bar chips share people.css)
  'src/features/presence/application/presence.store',
  'src/features/presence/application/people-ui.store',
  'src/features/presence/presentation/people.css',
  // presence: the answer for everybody (usePresenceView) and the one figure the occupancy layer draws (with the glide and silhouette options it adds)
  'src/features/presence/application/use-presence-view',
  'src/features/presence/presentation/presence-avatar',
  // occupancy: the privacy mode (Counts only hides identities, so health too) read by the Health panel
  'src/features/occupancy/application/occupancy.store',
  // occupancy: the sensor options of a presence sensor, embedded by the furniture inspector
  'src/features/occupancy/presentation/sensor-options',
  // ambient: the particle stream (draughts, rain in, radiator heat), the dust motes of a lit room and the vacuum note of a device card
  'src/features/ambient/presentation/stream',
  'src/features/ambient/presentation/dust',
  'src/features/ambient/presentation/vacuum-note',
  // walkthrough: whether a first person walk is on (the scene, the roof and the storeys read it) and the start of a walk (the room rail and the inspector call it)
  'src/features/walkthrough/application/walk.store',
  // daylight: the previewed sun the live sky follows, the floor overlay the plan draws, and the god rays and light shafts the scene's post stack and openings draw
  'src/features/daylight/application/daylight-preview.store',
  'src/features/daylight/presentation/daylight-overlay',
  'src/features/daylight/presentation/godrays',
  'src/features/daylight/presentation/shafts',
  // utilities: the pipe layer of the plan editor, and the alert banner's valve step and shut-off dialog
  'src/features/utilities/presentation/utility-layer',
  'src/features/utilities/presentation/utility-alert-step',
  'src/features/utilities/presentation/utility-shutoff-dialog',
  // utilities-layers: the valve review and pipe preview of the shut-off dialog (the Water layer panel opens them), and the plan tools' layer and the inspector section the plan editor embeds
  'src/features/utilities/application/utility-safety-ui.store',
  'src/features/utilities-layers/presentation/infra-plan-layer',
  'src/features/utilities-layers/presentation/infra-inspector',
  // alerts: the inbox (toast, open state, tabs) every feature posts to or toggles, the alert queue other surfaces read (the pipe layer, the command box) and the inbox chip the live bar and energy panel embed
  'src/features/alerts/application/inbox.store',
  'src/features/alerts/application/alerts.store',
  'src/features/alerts/presentation/inbox-chip',
  // polyhaven: the lazily loaded Poly Haven panels (model pick, HDRI browser, material browse) the catalog drawer, the paint panel and the material look open
  'src/features/polyhaven/presentation/polyhaven-lazy',
  // models: the lazily loaded Sketchfab model finder and plan budget meter the catalog drawer, the inspector and the plan settings open
  'src/features/models/presentation/sketchfab-lazy',
  // models: what the scene draws of the plan's imported models right now (the level of detail driver reports it, the budget meter reads it)
  'src/features/models/application/model-drawn.store',
  // catalog: the "Use a real model for this piece" section the furniture inspector embeds
  'src/features/catalog/presentation/swap-piece-model',
  // catalog: the "Light" section (make a placed model a light, its emitter and glowing materials) the furniture inspector embeds
  'src/features/catalog/presentation/light-model-section',
  // catalog: the "Split this model" section (keep one part of a multi-part model as a new piece, or replace the placed piece with it) the furniture inspector embeds
  'src/features/catalog/presentation/split-piece-model',
  // racks: opening a rack eases the scene camera to its front (the rig calls it with its goal)
  'src/features/racks/application/use-rack-camera',
  // racks: a wall between the camera and an open rack is lowered (the wall mesh asks)
  'src/features/racks/application/use-rack-open-walls',
  // racks: the question asked before a rack that holds equipment is removed (the plan store asks it) and the rack and device section of the furniture inspector
  'src/features/racks/application/rack-delete.store',
  'src/features/racks/presentation/rack-inspector',
  // anomaly: the home health scan the alert queue reads and the panel's open switch (the command box and the device cards ask for it)
  'src/features/anomaly/application/anomaly.store',
  'src/features/anomaly/application/health-ui.store',
  // maintenance: the board's open state (the command box and the inbox toast open it)
  'src/features/maintenance/application/maintenance-ui.store',
  // appliances: the barometer the alert queue turns into a storm note, and its alert switch
  'src/features/appliances/application/use-pressure',
  'src/features/appliances/application/pressure-prefs.store',
  // appliances: the pressure chips and settings (the live bars and the display panel embed them), the pressure card of a device, the entity pickers of the pressure and laundry links,
  // the laundry card styles (the laundry chip, the room devices and the wash line share wash-data.css) and the dawn rule status the curtain inspector reads
  'src/features/appliances/presentation/pressure-bits',
  'src/features/appliances/presentation/pressure-settings',
  'src/features/appliances/presentation/pressure-card',
  'src/features/appliances/presentation/pressure-link-group',
  'src/features/appliances/presentation/wash-link-group',
  'src/features/appliances/presentation/wash-data.css',
  'src/features/appliances/application/use-curtain-automation-status',
  // energy: the saved energy sources, the live figures and today's totals (the mobile energy cards, the car's charge ring and the new mobile dashboard read them)
  'src/features/energy/application/energy-sources.store',
  'src/features/energy/application/use-energy',
  'src/features/energy/application/use-energy-day',
  // plan-editor: the energy flow the owner has selected or is drawing (the flow lines in the scene and the live views read it)
  'src/features/plan-editor/application/flow-ui.store',
  // live: the live figures per room, house and history (the room rail, the room floor tint, the energy views, the wall slides), the layer switch state the pipes layer follows, the scene layers the 3D levels draw, and the live bar styles the room rail shares
  'src/features/live/application/live.store',
  'src/features/live/application/live-layer.store',
  'src/features/live/presentation/heat-map',
  'src/features/live/presentation/live-layers',
  'src/features/live/presentation/live.css',
  // live: the trend a card draws next to a reading (device cards, climate panel, the mobile energy card)
  'src/features/live/application/use-series',
  // replay: whether a past moment is on screen (the valve dialog says why its controls are off); every write guard reads the gate in replay/domain
  'src/features/replay/application/replay.store',
  // time-machine: the overlay layer registry every layer feature registers in, the hooks a layer reads (on, opacity, tier mode, the time cursor), the layer host the 3D levels draw and the one history request overlays share
  'src/features/time-machine/application/overlay-layer.registry',
  'src/features/time-machine/application/use-overlay-layer',
  'src/features/time-machine/application/time-cursor.store',
  'src/features/time-machine/application/overlay-layers.store',
  'src/features/time-machine/application/events-ui.store',
  'src/features/time-machine/application/history-series.service',
  'src/features/time-machine/application/events.service',
  'src/features/time-machine/presentation/overlay-layer-host',
  // guests: the Share dialog's "read-only link" page (the share pages load it on demand)
  'src/features/guests/presentation/guest-links',
  // sharing: whether the Share dialog is open and on which page (the dock, a plan card's menu and the catalog's "My pieces" open it) and its palette entries (the command box lists them)
  'src/features/sharing/application/share-ui.store',
  'src/features/sharing/application/share-commands.utils',
  // calendar: the events the dashboard calendar and the HUD chip read (the wall slides, the screensaver and the mobile clock card show what is next)
  'src/features/calendar/application/calendar.store',
  // health: whether the Health panel is open and for whom (Who is where and the live bar open it), and the person's motion activity for the marker glyph
  'src/features/health/application/health-ui.store',
  'src/features/health/application/use-activity-glyphs',
  'src/features/health/presentation/activity-glyph',
  // tools: the registry every feature registers its tools in (Tools sheet, mode bar pins, command palette), and the one line a tool says after it ran
  'src/features/tools/application/tool-registry.store',
  'src/features/tools/application/tool-message.store',
]);

const REACT_LIKE = /^(react|react-dom|next|zustand)(\/|$)/;

/** What a file at `from` may not import, as a message or null. */
function boundaryProblem(from, spec, { relative }) {
  const here = featureOf(from);
  const { kind, target } = resolveSpecifier(from, spec);
  // the composition root wires every feature and core service on purpose
  if (from.startsWith('src/core/di/')) return null;
  if (from.startsWith('src/core/') && kind === 'repo' && target.startsWith('src/features/'))
    return 'core never imports a feature: move the shared piece into core or behind a domain interface';
  if (kind === 'repo' && /^src\/core\/di\/container\.server$|\.server\.module$/.test(target)) {
    const browser =
      /^src\/core\/(components|hooks)\//.test(from) ||
      ['application', 'presentation'].includes(here?.layer);
    if (browser) return 'browser code never imports the server container or a server module';
  }
  if (!here) return null;
  if (here.layer === 'domain' && kind === 'package' && REACT_LIKE.test(target))
    return `domain is framework free: no "${spec}"`;
  if (kind !== 'repo') return null;
  const there = featureOf(target);
  const isModule = from.endsWith('.module.ts');
  if (target.startsWith('src/core/components/') && here.layer !== 'presentation')
    return `${here.layer} never imports UI (src/core/components)`;
  if (!there) return null;
  if (there.feature !== here.feature) {
    return there.layer === 'domain' || SHARED_KERNEL.has(target)
      ? null
      : `a feature only imports another feature's domain (its public contract), not its ${there.layer}`;
  }
  // same feature
  if (here.layer === 'domain') {
    if (['data', 'application'].includes(there.layer) && isModule) return null; // the Inversify module binds the implementations of its own feature
    if (there.layer !== 'domain') return `domain never imports ${there.layer}`;
  }
  if (here.layer === 'data' && (there.layer === 'presentation' || there.layer === 'application'))
    return `data never imports ${there.layer}`;
  if (here.layer === 'application' && (there.layer === 'presentation' || there.layer === 'data'))
    return `application never imports ${there.layer}: resolve interfaces from domain with getInjection`;
  if (here.layer === 'presentation' && there.layer === 'data')
    return 'presentation never imports data: go through the store or hook of application';
  return null;
}

const imports = {
  meta: { type: 'problem', schema: [], messages: { m: '{{ text }}' } },
  create(context) {
    const from = toRepoPath(context);
    const area = areaOf(from);
    if (area === 'other') return {};
    const check = (node, spec, relative = true) => {
      if (typeof spec !== 'string') return;
      if (/\.(ts|tsx)$/.test(spec) && !spec.endsWith('.d.ts'))
        return context.report({
          node,
          messageId: 'm',
          data: { text: `import without the file extension: "${spec}"` },
        });
      if (spec.startsWith('../'))
        return context.report({
          node,
          messageId: 'm',
          data: { text: `no relative parent imports: use the "@/" alias instead of "${spec}"` },
        });
      const problem = boundaryProblem(from, spec, { relative });
      if (problem) context.report({ node, messageId: 'm', data: { text: problem } });
    };
    return {
      ImportDeclaration: (n) => check(n, n.source.value),
      ExportNamedDeclaration: (n) => n.source && check(n, n.source.value),
      ExportAllDeclaration: (n) => check(n, n.source.value),
      ImportExpression: (n) => n.source.type === 'Literal' && check(n, n.source.value),
      TSImportType: (n) => n.argument?.literal && check(n, n.argument.literal.value),
      CallExpression(n) {
        const arg = n.arguments[0];
        if (!arg || arg.type !== 'Literal') return;
        const c = n.callee;
        if (c.type === 'Identifier' && c.name === 'require') check(n, arg.value);
        if (
          c.type === 'MemberExpression' &&
          c.object.name === 'vi' &&
          ['mock', 'doMock', 'importActual'].includes(c.property.name)
        )
          check(n, arg.value);
      },
    };
  },
};

const filename = {
  meta: { type: 'problem', schema: [], messages: { m: '{{ text }}' } },
  create(context) {
    const from = toRepoPath(context);
    if (areaOf(from) === 'other') return {};
    return {
      Program(node) {
        const problem = namingProblem(from);
        if (problem)
          context.report({
            node,
            loc: { line: 1, column: 0 },
            messageId: 'm',
            data: { text: problem },
          });
      },
    };
  },
};

/** The function a node sits in, and the one name it is known by (a declaration's, or the variable a (memo wrapped) arrow is assigned to). */
const enclosingFunction = (ancestors) => {
  for (let i = ancestors.length - 1; i >= 0; i--)
    if (
      /^(FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/.test(ancestors[i].type)
    )
      return { fn: ancestors[i], parents: ancestors.slice(0, i) };
  return null;
};
const nameOf = (fn, parents) => {
  if (fn.id) return fn.id.name;
  let p = parents.length - 1;
  while (
    p >= 0 &&
    parents[p].type === 'CallExpression' &&
    /^(memo|forwardRef)$/.test(calleeName(parents[p]))
  )
    p--; // memo(() => ...)
  return parents[p]?.type === 'VariableDeclarator' ? parents[p].id.name : '';
};
const calleeName = (call) => (call.callee.type === 'Identifier' ? call.callee.name : '');

/** Resolving from the container costs a map lookup per call: fine once (module scope, an action, an effect, an event handler), wrong for every render or every frame. */
const noDiInRender = {
  meta: { type: 'problem', schema: [], messages: { m: '{{ text }}' } },
  create(context) {
    return {
      CallExpression(node) {
        if (calleeName(node) !== 'getInjection') return;
        const ancestors = context.sourceCode.getAncestors(node);
        const here = enclosingFunction(ancestors);
        if (!here) return;
        const name = nameOf(here.fn, here.parents);
        const parent = here.parents.at(-1);
        const argOf = parent?.type === 'CallExpression' ? calleeName(parent) : '';
        const text =
          !here.fn.async &&
          /^(use[A-Z0-9]|[A-Z][a-z0-9])/.test(name) &&
          !/^(use(Effect|LayoutEffect|Callback)|set|on)/.test(argOf)
            ? `getInjection inside "${name}" runs on every render: resolve it at module scope or inside an action, effect or event handler`
            : argOf === 'useFrame'
              ? 'getInjection inside a useFrame callback runs every frame: resolve it once outside the callback'
              : /^use\w*Store$|^useSelector$/.test(argOf)
                ? 'getInjection inside a store selector runs on every store change: resolve it outside the selector'
                : '';
        if (text) context.report({ node, messageId: 'm', data: { text } });
      },
    };
  },
};

export default { rules: { imports, filename, 'no-di-in-render': noDiInRender } };
