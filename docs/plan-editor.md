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
- A legacy composite (`Def.legacy` with `Def.splitInto`: a kitchen unit with its sink and tap baked in, a sofa with its cushions) can be taken apart: `splitComposite(plan, id)` in `domain/split-composite.utils.ts` replaces it by the empty carcass (same id, same place) and one item per separate part at the spot it stood, turned and lifted with the piece and scaled when the piece was resized; the finish, lock and level carry to every part, the linked entity goes to the part flagged `entity` (else the carcass), params are dropped. The plan store action `separateParts(id)` (inspector group "Parts") and `separateAllParts()` (the palette row "Separate built-in parts in this plan" and the Furniture tools button, shown only while the plan has composites) each commit one undo step. Nothing converts a plan by itself: saved plans keep their legacy pieces and look the same until the owner runs the command. The recipes and what each piece is replaced by are in [catalog-split-audit.md](catalog-split-audit.md).

- `perchElev` counts a height adjustable desk at the height it is set to, and the pieces standing on it move with it when its height changes ([standing-desk.md](standing-desk.md)).

## Composition

`src/app/_shell/editor-2d.tsx` composes the plan layers with the surroundings underlay and align bar (`site`) and the trace bar (`trace`); `src/app/_shell/edit-strip.tsx` is the compact edit toolbar above the mode bar. The dashboard loads the editor through `lazyPanels.ts`.

## Rules of this feature

- Per frame and per pointer move code stays plain: no container lookups in handlers that run on every move.
- The plan is only changed through the plan store (`editPlan`, `beginEdit` / `endEdit` for gestures); a gesture is one undo step.
- Plans saved by older versions keep loading: new fields are read with a default.


## Corridor settings (Building panel, entrance "Building hallway")

`Building.hallway` (optional, every field bounded by `src/features/plans/domain/hallway-look.utils.ts`, edited through `src/features/plan-editor/domain/plan-ops-hallway.utils.ts`, one undo step per change): corridor length and width, wall colour, floor, light colour, end window, extinguisher, mailboxes; the number plate and doormat of your own door; the neighbours' doors (how many, first number, colour or mixed, material, doormats); the stairwell door (which end, colour, glass or solid, exit sign, opens when you come near / held open / locked shut, a Home Assistant cover or sensor to follow); the lift (on or off, where, door finish, car inside, door width, floor display, call button, speed, opens when you come near / held open / out of order, a Home Assistant entity to follow). Doors and lift animate by transform only; they jump on Eco, Light and with reduced motion. The colour of your own front door is the door's own colour in the plan.
