# Plan editor

The 2D editor (Plan mode), its inspector panels and the edit helpers they share with the 3D edit overlay. Code lives in `src/features/plan-editor/`; the composition components that place it on screen are in `src/app/_shell/`.

## Layers

- `domain/` pure logic, no framework and no store:
  - plan operations split by concern: `plan-ops-walls.utils.ts`, `plan-ops-room-move.utils.ts`, `plan-ops-room-shape.utils.ts`, `plan-ops-openings.utils.ts`, `plan-ops-items.utils.ts`, `plan-ops-levels.utils.ts`, `plan-ops-scope.utils.ts`;
  - the plan canvas: `blueprint.utils.ts` (grid), `blueprint-paper.utils.ts` (paper and line colours, floor and wall fills), `plan-style.utils.ts` (accent, warning, mono type), `plan-point.utils.ts` (snap grid, `openingAt`), `hit.utils.ts` (touch hit size), `plan-layer.model.ts` (props of a tool layer);
  - editing helpers: `rotation.utils.ts`, `perch.utils.ts` (what a piece that perches rests on: see below), `split-composite.utils.ts` ("Separate parts"), `edit-hints.utils.ts`, `annotations.utils.ts`, `annotation-tools.utils.ts`, `item-params.utils.ts`; the picking and placement maths shared with the 3D overlay (`edit-math`, `pick-math`, `pick-rank`, `gizmo-pick`, `placement`) belong to the 3D half.
- `application/` zustand stores of the tools (`annotate-ui`, `wall-ui`, `pillar-ui`, `paint` which persists the recent colours through `dbStorage`), the gesture and view hooks (`use-gesture`, `use-plan-view`, `use-plan-camera`, `use-plan-keys`, `use-plan-point`, `use-plan-pointer`, `use-layer-pointer`, `use-colour-drag`) and the event logic they call (`place-with-tool`, `drag-move`, `grabs`, `paint-at`, `pointer-env`, `level-plan`, `one-step`, `close-inspector`).
- `presentation/` the SVG layers of the canvas (`plan-layers.tsx` composes the backdrop, structure and overlay layers; `editor-layers.tsx` and friends), the marks (openings, pillars, stairwells, hallway, dimensions, annotations, device pins), the toolbars and the inspector panels (`plan-inspector`, `furniture-inspector`, `link-inspector`, `paint-panel`, `pillar-panel`, `building-panel`, `void-panel`, `room-items`, `surface-look`, `material-look`, ...).

## What other features use

- Domain files are importable by anyone: `plan-style.utils`, `blueprint-paper.utils`, `plan-point.utils`, `hit.utils`, `blueprint.utils`, `plan-layer.model`.
- Presentation and application entries listed in `SHARED_KERNEL` (`scripts/arch/eslint-plugin.mjs`): `inspector-shared` (Group, ColorPicker, LevelTag), `material-fields` (ColourField, MatSwatch, MaterialGrid), `material-look`, `close-inspector.utils`.
- Where things the editor used to own went: the number field is `src/core/components/ui/num-field.tsx` and groups its held `+`/`-` steps into one undo step through `src/core/services/edit-history/edit-history.runtime.ts` (the plan store binds it); the compact layout sheets are `src/core/components/ui/compact-*.css`; the plan file export and import is `src/features/plans/application/plan-file.service.ts` (it resolves the trace and floor photo parts through their use case contracts); the plan list messages, `PlanGlyph` and `PlansIntent` are in `plans`; `TopDown` is `catalog/presentation/top-down.tsx`; the fit tool is in `measure`; the garden tools and panels are in `garden`; the car panels in `cars`.

## Pieces that perch, and separating parts

- A catalog kind with `perch: true` (a hob, a sink, a kettle, a pillow, a printer, a lamp) rests on whatever is under it: `perchElev` in `domain/perch.utils.ts` returns the top of the highest piece of the same level whose footprint covers the piece's centre (a worktop, a table top, a mattress, a seat, the top shelf; a surface is a plain part covering at least 35% of the footprint, trims excluded; walls, rugs, ceiling pieces, stairs and the piece itself never support; the support's own elevation and resize count, so a mug on a tray on a counter stacks). It sets the elevation of the ghost while placing from the catalog (`ghostAt`), and of the piece while it is dragged (`stepMove` in `presentation/edit/controller-gesture.utils.ts`): a piece that was riding a surface falls to the floor when dragged off it, a piece the user floated by hand keeps its height. Alt keeps the height (no snapping), and the inspector has "Rest on what is under it" next to the elevation field and its presets; the elevation arrow and the 5 cm keys work as for every piece. Walls and `solid` pieces still block placement; no other piece does, so a hob goes over a carcass freely.
- A legacy composite (`Def.legacy` with `Def.splitInto`: a kitchen unit with its sink and tap baked in, a sofa with its cushions) can be taken apart: `splitComposite(plan, id)` in `domain/split-composite.utils.ts` replaces it by the empty carcass (same id, same place) and one item per separate part at the spot it stood, turned and lifted with the piece and scaled when the piece was resized; the finish, lock and level carry to every part, the linked entity goes to the part flagged `entity` (else the carcass), params are dropped. The plan store action `separateParts(id)` (inspector group "Parts") and `separateAllParts()` (the palette row "Separate built-in parts in this plan" and the Parts button of the tool rail, shown only while the plan has composites) each commit one undo step. Nothing converts a plan by itself: saved plans keep their legacy pieces and look the same until the owner runs the command. The recipes and what each piece is replaced by are in [catalog-split-audit.md](catalog-split-audit.md).

- `perchElev` counts a height adjustable desk at the height it is set to, and the pieces standing on it move with it when its height changes ([standing-desk.md](standing-desk.md)).

## Racks in the 2D editor

The Rack Manager ([rack-manager.md](rack-manager.md)) adds two kinds of item the editor treats specially, through `isMounted`, `isRackItem` and `unlinkedCopy` in `src/features/racks/domain/rack-consumers.utils.ts`:

- **A rack is a footprint.** `presentation/rack-mark.tsx` draws it in `plan-bits.tsx` instead of the hatched pillar: a plain outline, a thick bar along the front edge (70 % of the width, 5 cm, the side the equipment faces) and `Name 12U` upright at the centre (the name is `Item.gear.label`, else the kind's label). The size fields of the inspector are hidden (`Size follows the rack kind.`): a rack is rigid.
- **Mounted equipment is not drawn** and is not an editor object of its own: no device pin or marker (`device-pins.tsx`, `ha-markers.tsx`; the rack panel links it), not picked in plan mode (`pick-index.utils.ts`), no solid or collision (`placement.utils.ts`), nothing perches on it (`perch.utils.ts`), no vacuum grid or desk carry. Anything that lists floor pieces goes through `floorItems`.
- **Duplicate** (`cloneItem` in `application/item-ops.service.ts`, one undo step): a rack is copied with its equipment (labels travel; entity links, extras, door contacts, serial and asset tags do not) and the copy is selected; a mounted piece goes to the first free place of its own rack and face with its label and colour, no links; when the rack has no room it becomes a plain floor copy (no mount, no elevation, no links).
- **Delete**: a rack that holds equipment opens the delete dialog (`Unmount all` sets the equipment on the floor in front of the rack, `Delete all`, Cancel); an empty rack or a single piece is removed at once. Copying a level (`plan-ops-levels.utils.ts`) keeps a mounted piece in the copy of its rack through `unlinkedCopy` (no extra links, door contacts, notes, serial or asset); with no copied rack it becomes a plain item.

## Composition

`src/app/_shell/editor-2d.tsx` composes the plan layers with the surroundings underlay and align bar (`site`) and the trace bar (`trace`); `src/app/_shell/tool-rail.tsx` is the editing tool rail (below). The dashboard loads the editor through `lazyPanels.ts`.

## The tool rail, the context bar and where panels open

One rail for Plan, Furniture and Link mode on every layout (`src/app/_shell/tool-rail.tsx`; groups in `application/rail-groups.utils.ts`; design: [ux-redesign-plan.md](ux-redesign-plan.md) phase 5). Registry tools are described once (`plan-tool.registry.ts`, `furniture-tool.registry.ts`); a rail group only names them by id, so the Tools sheet, the palette and the hotkeys keep working untouched.

| Mode | Rail buttons | Plan menu |
|---|---|---|
| Plan | Select, Build (Wall, Room, Door, Window, Pillar, Stairs opening), Surfaces (Paint, Garden, Garden lines), Measure (Ruler, Notes), Systems (Pipes, Circuits, Wi-Fi survey) | Building and levels, Surroundings, Sunlight, Trace image, Sync from Home Assistant, then Templates, Export plan, Import plan, Reset to starter |
| Furniture | Select (Select, Pick through), Catalog, Paint, Edit (Duplicate, Rotate, Lock, Delete), Parts (only when the plan has pieces with parts built in) | none |
| Link | Entities, Areas, Sync, Energy | none |

- A button of one tool toggles it; a button of several opens a flyout (a menu: arrow keys, Esc or Left closes it, focus returns to the button) and shows the tool that is on, else the one used last (`rail-ui.store.ts`, kept for the session).
- Undo and redo are in the mode bar on the regular layout and in the rail on the compact ones.
- The hotkeys (`use-hotkeys.ts`, `use-plan-keys.ts`, `use-furniture-keys.ts`) are unchanged: pressing 2 picks Wall and the Build button shows it.
- Placement: a floating column at the left on the regular layout (the left drawers, the title block and the Fit chips open to its right); a full-height column between the top strip and the mode bar on compact landscape (a 7 inch panel keeps 392 of 480 px for the scene); a strip above the mode bar on a portrait phone (its height is `--tools-h`). The rail is one tab stop (roving tabindex, arrow keys, Home and End).
- The **context bar** (`rail-context.tsx`) is on compact layouts and on a touch screen with the regular layout: the one line of help, Done for a wall, line, ruler or note that goes on until told to stop, Cancel / Turn / Place while a piece waits, the quick buttons of the selected piece, the Link progress chip and, on compact layouts, **Edit** (opens the inspector as a sheet: a tap on a piece must not cover the canvas by itself). The nudge pad (arrows that move the selection) sits at the right end of the free area. With a mouse the 3D view draws its own hint line and there is no context bar.
- **Where panels open.** Regular layout: the catalog, entities and building panels open at the left beside the rail, the inspector at the right. Compact landscape: every panel is a side sheet at the right. Portrait phone: a bottom sheet (the catalog rests at 38 percent of the height so the scene keeps at least 45 percent; one tap on the handle opens it to half and full). The camera never hides the thing being edited: the rail, the sheets and the panels report what they cover (`use-editor-insets.ts`, `src/core/lib/view-inset.store.ts`), and `ViewInset` (`presentation/edit/view-inset.tsx`) shifts the picture to the middle of what stays visible and pans the selected piece out from behind a panel. This now applies on the regular layout too (Furniture and Link views); with nothing covering the canvas the picture is untouched.
- **Esc.** One Esc closes the topmost thing. `src/core/utils/escape-claim.utils.ts`: the panel stack registers whether an open panel, menu or dialog takes the key; the editors' own Esc handlers (`use-plan-keys.ts`, `use-furniture-keys.ts`, `use-layer-pointer.ts`, the paint picker and the energy flow panel) ask `escapeTaken(e)` first, so Esc with a panel open closes the panel and the tool or selection stays; the next Esc is the editor's.

### Link mode room fields

Selecting a room in Link mode opens the Link inspector (`presentation/room-link.tsx`): Home Assistant areas, the temperature and humidity sensors, the **Fan** field, then presence, power and the other sensors.

- **Fan** (`presentation/room-fan-field.tsx`, stored as `Room.fans`, edits in `domain/room-fan-edit.utils.ts`) names the entities that are the room's fan. The room shows them and one tap switches them ([architecture](architecture.md) and `plans/domain/room-fans.utils.ts` for what a tap toggles).
- A two gang wall switch has no `fan.*`: pick its Fan gang, for example `switch.bathroom_switch_left`, not the Light gang. The picker lists fans first (a `fan.*`, or a switch or helper named Fan, Extractor, Ventilation and the like); **Show all switches** drops that filter.
- When Home Assistant puts a fan in the room's areas that the room does not have yet, a chip offers it ("Use Fan in this area"): one tap adds it, nothing is added silently.
- A room takes up to 6 fans; at 6 the picker is hidden and a note says so. Removing the last one removes the key. Each change is one undo step, and Clear link also clears the fans.

## Rules of this feature

- Per frame and per pointer move code stays plain: no container lookups in handlers that run on every move.
- The plan is only changed through the plan store (`editPlan`, `beginEdit` / `endEdit` for gestures); a gesture is one undo step.
- Plans saved by older versions keep loading: new fields are read with a default.

## Tap alternatives

Every drag has a way to do the same with taps or a field, for a touch screen with no keyboard (the 800x480 kiosk) and for anyone who cannot drag. The nudge pad (`presentation/nudge-pad.tsx`, logic in `application/nudge.utils.ts`) moves what is selected 5 cm per tap (hold: repeats after 400 ms every 120 ms, the whole hold is one undo step); up and down mean up and down the screen, in the furniture view with the camera's current turn. It moves a piece (not a locked one), a pillar, a room with its walls, openings, alcoves and furniture, a wall, a stairs opening (not an automatic one), a garden area, a path, and a note, arrow, dimension or zone picked with the Notes tool. The arrow keys of the furniture view call the same function (`nudgeItem`).

The Room tool and the Stairs opening tool also take two taps (`application/rect-draw.utils.ts`, `releaseRectangles` in `application/place-with-tool.utils.ts`): a press that stays within the tap allowance keeps its corner pending (a dot, no undo step open), the next tap sets the opposite corner and adds the rectangle with the same minimum sizes and snapping as a drag (Shift on the closing tap still extends the room the first corner is in); a too small second tap keeps the corner. Esc, Done and picking another tool drop the pending corner. One rectangle is one undo step.

| Mode | Drag | Tap alternative | Where it lives |
| --- | --- | --- | --- |
| Plan | Room tool: drag a rectangle | Tap two opposite corners | `use-plan-pointer.ts`, `place-with-tool.utils.ts` |
| Plan | Stairs opening tool: drag a rectangle | Tap two opposite corners | same |
| Plan | Move a room (with its walls, doors and furniture) | Nudge pad; inspector Position X and Y | `nudge.utils.ts`; `plan-inspector.tsx` |
| Plan | Resize a room | Inspector Inside size, Width and Depth | `plan-inspector.tsx` |
| Plan | Move a wall | Nudge pad | `nudge.utils.ts` |
| Plan | Drag a wall end (reshape, joined corners follow) | Inspector Length moves the far end along the wall. No tap way to move one end sideways: see Not covered below | `plan-inspector.tsx` |
| Plan | Slide a door or window along its wall | Inspector Position on wall, From start and From end | `opening-fields.tsx` |
| Plan | Move a stairs opening; drag its corners | Nudge pad; inspector Left edge, Top edge, Width, Depth | `void-panel.tsx` |
| Plan | Move a pillar; drag its corner grips | Nudge pad; inspector X, Y, Width, Depth | `pillar-panel.tsx` |
| Plan | Garden tool: drag a patio, lawn or pond | A Ready-made size in the Garden panel drops one with one tap, then Width and Depth | `ground-panel.tsx`, `ground-tool.store.ts` |
| Plan | Move, resize or turn a garden area | Nudge pad; inspector Left edge, Top edge, Width, Depth, Turn and Turn 90 | `ground-panel.tsx` |
| Plan | Move a path or road | Nudge pad. One point of it: see Not covered below | `nudge.utils.ts` |
| Plan | Garden lines: draw a path | Already taps: one tap per point, Done finishes | `lines-tool.store.ts` |
| Plan | Paint tool: drag to keep painting | Tap each wall, room or piece | `paint-at.utils.ts` |
| Plan | Move a note, arrow, dimension or zone | Nudge pad while it is picked with the Notes tool | `nudge.utils.ts` |
| Plan | Notes tool: drag a zone out | None yet: see Not covered below. Arrows and dimensions already take two taps | `annotate-layer.tsx` |
| Plan | Pipes: move a line or a point | Move pipe left, right, up, down in the Pipes bar | `utility-bar.tsx` |
| Plan | Circuits: drag a rectangle round the things on a circuit | Tap them one by one | `infra-plan-layer.tsx` |
| Plan | Trace image: move, scale, turn | Trace panel: Centre, east; Centre, south; Image width; Turn; and the turn buttons | `trace-place.tsx` |
| Plan | Drag the map under the plan (Surroundings) | Move the map and Turn buttons of the align bar | `site-align-bar.tsx` |
| Plan | Drag the empty floor to look around | Fit button in the plan corner; pinch to zoom | `plan-bits.tsx`, `use-plan-camera.ts` |
| Furniture | Move a piece | Nudge pad; arrow keys (Shift 1 cm, Ctrl 25 cm); inspector X and Y; or pick it from the catalog and tap where it goes | `nudge.utils.ts`, `use-furniture-keys.ts`, `furniture-inspector.tsx` |
| Furniture | Turn a piece with the ring | Quick toolbar Turn buttons; inspector Rotation and Turn presets; R and [ ] keys | `quick-toolbar.tsx`, `furniture-inspector.tsx` |
| Furniture | Lift a piece with the arrow | Quick toolbar Raise and Lower; inspector Height from floor and its presets; Page Up and Page Down | `quick-toolbar.tsx`, `furniture-inspector.tsx` |
| Furniture | Drag a card from the catalog onto the scene | Tap the card to get a ghost, tap where it goes, press Place | catalog panel, `controller-place.utils.ts` |
| Furniture | Orbit or pan the camera | Camera presets | `camera-presets.tsx` |
| Link | Orbit or pan the camera | Same as in Furniture | same |
| Link | Connect energy: from a source to a target | Tap the source, then the target | `flow-panel.tsx` |

Not covered (a drag with no tap way yet):

- Moving one end of a wall sideways, with the walls joined to it following (inspector Length only changes the length; the nudge pad moves the whole wall).
- Moving one point of a garden path or road (the nudge pad moves the whole path; Add a point inserts one; deleting and drawing again changes it).
- Drawing a zone in the Notes tool (a zone is made by a drag; it needs a two tap mode like the Room tool).


## Corridor settings (Building panel, entrance "Building hallway")

`Building.hallway` (optional, every field bounded by `src/features/plans/domain/hallway-look.utils.ts`, edited through `src/features/plan-editor/domain/plan-ops-hallway.utils.ts`, one undo step per change): corridor length and width, wall colour, floor, light colour, end window, extinguisher, mailboxes; the number plate and doormat of your own door; the neighbours' doors (how many, first number, colour or mixed, material, doormats); the stairwell door (which end, colour, glass or solid, exit sign, opens when you come near / held open / locked shut, a Home Assistant cover or sensor to follow); the lift (on or off, where, door finish, car inside, door width, floor display, call button, speed, opens when you come near / held open / out of order, a Home Assistant entity to follow). Doors and lift animate by transform only; they jump on Eco, Light and with reduced motion. The colour of your own front door is the door's own colour in the plan.
