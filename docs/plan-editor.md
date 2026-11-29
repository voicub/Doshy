# Plan editor

The 2D editor (Plan mode), its inspector panels and the edit helpers they share with the 3D edit overlay. Code lives in `src/features/plan-editor/`; the composition components that place it on screen are in `src/app/_shell/`.

## Layers

- `domain/` pure logic, no framework and no store:
  - plan operations split by concern: `plan-ops-walls.utils.ts`, `plan-ops-room-move.utils.ts`, `plan-ops-room-shape.utils.ts`, `plan-ops-openings.utils.ts`, `plan-ops-items.utils.ts`, `plan-ops-levels.utils.ts`, `plan-ops-scope.utils.ts`;
  - the plan canvas: `blueprint.utils.ts` (grid), `blueprint-paper.utils.ts` (paper and line colours, floor and wall fills), `plan-style.utils.ts` (accent, warning, mono type), `plan-point.utils.ts` (snap grid, `openingAt`), `hit.utils.ts` (touch hit size), `plan-layer.model.ts` (props of a tool layer);
  - editing helpers: `rotation.utils.ts`, `edit-hints.utils.ts`, `annotations.utils.ts`, `annotation-tools.utils.ts`, `item-params.utils.ts`; the picking and placement maths shared with the 3D overlay (`edit-math`, `pick-math`, `pick-rank`, `gizmo-pick`, `placement`) belong to the 3D half.
- `application/` zustand stores of the tools (`annotate-ui`, `wall-ui`, `pillar-ui`, `paint` which persists the recent colours through `dbStorage`), the gesture and view hooks (`use-gesture`, `use-plan-view`, `use-plan-camera`, `use-plan-keys`, `use-plan-point`, `use-plan-pointer`, `use-layer-pointer`, `use-colour-drag`) and the event logic they call (`place-with-tool`, `drag-move`, `grabs`, `paint-at`, `pointer-env`, `level-plan`, `one-step`, `close-inspector`).
- `presentation/` the SVG layers of the canvas (`plan-layers.tsx` composes the backdrop, structure and overlay layers; `editor-layers.tsx` and friends), the marks (openings, pillars, stairwells, hallway, dimensions, annotations, device pins), the toolbars and the inspector panels (`plan-inspector`, `furniture-inspector`, `link-inspector`, `paint-panel`, `pillar-panel`, `building-panel`, `void-panel`, `room-items`, `surface-look`, `material-look`, ...).

## What other features use

- Domain files are importable by anyone: `plan-style.utils`, `blueprint-paper.utils`, `plan-point.utils`, `hit.utils`, `blueprint.utils`, `plan-layer.model`.
- Presentation and application entries listed in `SHARED_KERNEL` (`scripts/arch/eslint-plugin.mjs`): `inspector-shared` (Group, ColorPicker, LevelTag), `material-fields` (ColourField, MatSwatch, MaterialGrid), `material-look`, `close-inspector.utils`.
- Where things the editor used to own went: the number field is `src/core/components/ui/num-field.tsx` and groups its held `+`/`-` steps into one undo step through `src/core/services/edit-history/edit-history.runtime.ts` (the plan store binds it); the compact layout sheets are `src/core/components/ui/compact-*.css`; the plan file export and import is `src/features/plans/application/plan-file.service.ts` (it resolves the trace and floor photo parts through their use case contracts); the plan list messages, `PlanGlyph` and `PlansIntent` are in `plans`; `TopDown` is `catalog/presentation/top-down.tsx`; the fit tool is in `measure`; the garden tools and panels are in `garden`; the car panels in `cars`.

## Composition

`src/app/_shell/editor-2d.tsx` composes the plan layers with the surroundings underlay and align bar (`site`) and the trace bar (`trace`); `src/app/_shell/edit-strip.tsx` is the compact edit toolbar of the dock. The dashboard loads the editor through `lazyPanels.ts`.

## Rules of this feature

- Per frame and per pointer move code stays plain: no container lookups in handlers that run on every move.
- The plan is only changed through the plan store (`editPlan`, `beginEdit` / `endEdit` for gestures); a gesture is one undo step.
- Plans saved by older versions keep loading: new fields are read with a default.
