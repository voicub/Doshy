# Floor plan import

Turn a measured file or a picture into walls, doors, windows, rooms and furniture, line it up with the plan you already have, and set north. Everything lives in the **Floor plan** panel (Plan mode, edit strip: Trace image; command box: "Floor plan image to trace over..."). The panel has three parts: the picture tools of [design-tools.md](design-tools.md#floor-plan-from-a-picture-plan-mode) (`src/features/trace`), the drawing import described here (`src/features/floor-import`), and **North**.

## What you can import

| file | what is read | what is NOT read |
|---|---|---|
| **DXF** (ASCII) | LINE, LWPOLYLINE, old POLYLINE, ARC (curves become straight pieces), block INSERTs (a block named like a door or window becomes a door or window, other blocks are expanded one level), layers, `$INSUNITS` | binary DXF (the panel says to save it as ASCII), SPLINE, ELLIPSE, HATCH, text, dimensions, 3D |
| **SVG** | lines, polylines, polygons, rects, paths (curves flattened), group transforms, the size in `width`/`height`/`viewBox` when it has units | text, `<use>`, circles, clipping; an SVG with no shapes (only an embedded picture) is used as a picture instead |
| **GeoJSON** | polygons and lines (building footprints, rooms); lon/lat are projected to metres around the middle of the file, plan up is north | points; a drawing over 500 m across gets a warning (it is probably a street, not a flat) |
| **RoomPlan JSON** | Apple RoomPlan `CapturedRoom` or `CapturedStructure` JSON: walls, doors, windows, openings, floors, objects, sections; the lowest story | other stories (a note says how many were left out), dishwashers (no catalog kind); curved walls become 15 degree pieces |
| **PNG, JPG, WebP, GIF, BMP, AVIF, HEIC** | goes to the floor plan picture under the plan (resized to 2048 px, stored as a resource) | HEIC only where the browser decodes it (Safari, recent Chrome on a Mac); otherwise the panel says to export a JPG |
| **PDF** | refused with the reason | a browser can show a PDF but has no API to hand a page to a canvas, and reading one needs a PDF library (a new dependency). Export the page as PNG or JPG, or the drawing as DXF or SVG |

**Scanning apps.** Implemented and tested: Apple **RoomPlan** JSON (`CapturedRoom`, `CapturedStructure`, array of rooms). The reader follows Apple's documented model (https://developer.apple.com/documentation/roomplan/capturedroom, centred transforms, Y up, metres) and accepts a transform as 16 numbers or 4 columns and a category as `{"wall":{}}` or `"wall"`, because the exact JSON of a device export could not be verified here (no LiDAR device). **Not implemented, only documented:** Polycam, Canvas, magicplan, Matterport, Scaniverse and other apps. They export DXF, SVG or PDF; use those (DXF and SVG are read, PDF is not).

## The steps

1. **Choose a file** ("Import a drawing or scan"). Nothing touches the plan yet.
2. **Review the drawing**: how many walls, doors and windows, named rooms and furniture were found, and plain-word notes (curves flattened, layers that look like furniture, an unknown unit).
3. **Size and position**: the unit the file says (or the one that makes a flat 2 to 120 m across; pick another from the list), **its longest side really is...** to fix the size from one length you know, layers to use (layers named like furniture, dimensions, text or hatches start off), **Walls are drawn as two lines** (on by default when more than half of the wall length has a partner line 4 to 40 cm away: pairs become one wall on their centre line and short end caps go), **Straighten it square to the plan** (turns by the dominant wall angle), turn buttons (90 and 1 degree), and **Line it up on my walls**.
4. **What to do with it**: *Add as a new floor* (default when the floor has walls), *Replace the walls of this floor* (walls, doors and windows of the active level, and its rooms unless Rooms is off; furniture stays), or *Snap my walls to it*.
5. **What changes** lists counts, notes and, for snapping, every wall that moves with how far (hover or focus one: it is drawn bold on the plan). The plan shows the preview: new walls in the accent colour, walls that go dashed red, moved walls amber (old position dashed), new rooms as faint rectangles, doors and windows as small circles.
6. **Add to my plan** applies the whole import with ONE `editPlan`: one undo step. It is rebuilt from the plan as it is at that moment, so edits made while the preview was open are kept.

### How a drawing becomes plan walls

`parse*` (per format, units kept as read) then `tidyMeasured` (layers off, unit to metres, optional reference length, door gaps bridged, `cleanWalls`) then `placeMeasured` (turn, move so the middle sits on the middle of the floor, optional two-point match) then `buildImport`. `cleanWalls` makes near-level and near-upright walls exact, merges overlapping and touching pieces on one line, collapses double-line walls, joins ends within 10 cm (two walls turning a corner meet where their lines cross) and drops pieces under 10 cm. Doors and windows attach to the nearest wall within 30 cm (or 0.6 of their width: a door drawn with its swing has its middle off the wall) that runs the way the file says; a door that sits on no wall is left out and the review says so. CAD files draw a wall that stops at a door: the gap is bridged first so the door has a wall to sit in.

**Rooms** come from the closed loops the walls make (a planar graph walked face by face, dead ends ignored, loops under 1 m2 skipped), or from the outlines the file gave (RoomPlan floors, GeoJSON features with a name). A plan room is an axis-aligned rectangle: a rectangle gives one room, an L-shaped loop is cut into rectangles (the biggest is the room, the rest are its alcoves with `parent` set), a slanted loop that fills at least 80 percent of its bounding box becomes that box, anything else is left out with a note (its walls are kept). Names come from the file when it has them, else "Room N".

**Furniture** only from RoomPlan: category to a catalog kind (`ROOMPLAN_KINDS` in `roomplan-parse.utils.ts`: bed, sofa, table, chair, toilet, bathtub, sink, refrigerator, stove, oven, washer, storage, television, fireplace, stairs; every id is checked against the catalog in a test). Size and height come from the scan; the catalog sizes are not touched.

### Line it up on my walls (two-point match)

Click a corner of the drawing, then the same corner on your plan, then a second pair. The drawing is moved and turned (not resized) so the pairs meet (`twoPointMatch`). Drawing clicks snap to the drawing's wall ends and plan clicks to your wall ends (14 screen pixels). Esc cancels. On a small screen the panel steps aside and a one-row bar says what to click. Changing the unit, the turn or the position forgets an old match.

### Snap my walls to it

Each of your walls looks for the measured line it runs along: within 8 degrees of parallel, both ends within the chosen distance (5 to 100 cm, default 30), overlapping at least 40 percent of the wall. The wall moves onto the line and corners move to where their walls' lines cross (a corner with only one snapped wall slides along it). Rooms follow: a room edge that lay on a moved wall (within 15 cm) moves with it. Furniture, doors and windows keep their place (a door keeps its position along its wall). **Also add walls you do not have yet** adds the measured stretches no wall of yours covers (longer than 30 cm). Nothing moves further than 1.5 times the distance. With more than 1500 walls on the floor the pass is skipped.

## Trace assist (pictures)

With a picture under the plan, **Trace the walls** has **Snap walls to the lines in the picture**: the first time it is switched on the picture is scanned in slices (Sobel edges, thinned, Hough transform over any angle, runs split at gaps so a door stays a gap, near-level and near-upright lines made exact, at most 80 lines). While the Wall tool draws, a wall end locks onto a found corner, then onto a found line; Alt places it freely. The lines are drawn faint and dashed while the Wall tool is active. **Snap my walls to these lines...** sends them (in plan metres) to the same review as a drawing, in snap mode, so you see every move before applying. The older **Look for walls** (level and upright strokes of a light page, accept all as one undo step) is unchanged.

**Set the scale** also offers one tap for things whose length people know (doors 80, 90 and 100 cm, a window 120 cm, an A4 sheet), `src/features/floor-import/domain/calibration.utils.ts`. Widths differ between countries: measure yours when you can. Straighten, opacity, lock, centre, fit and the numeric scale are in the picture tools.

## North

`Plan.bearing` (degrees clockwise from true north of the direction that is up on the plan; the sun, the compass and the surroundings already read it) is the plan's north, so no new plan field was needed. The **North** block has a compass (drag the needle, one undo step per drag), a number box, and **Set north from a line**: click two points along something whose compass direction you know (a street, the north arrow of a drawing) and pick which of eight directions it points. The scale of a picture is `Trace.scale` (metres per pixel) and its calibration, rotation, opacity and lock are the existing `plan.trace` fields, which the plan file and the database already carry; this feature adds **no plan field, table or migration**.

## Limits and what could not be verified

- Not run against real CAD files from the owner's architect, a real RoomPlan export or a real LiDAR scan: every format is tested on synthetic fixtures built from the documented structure (a 3 room flat as DXF in millimetres, SVG in metres, a GeoJSON footprint, a RoomPlan scan with doors, windows, floors, sections and furniture) and by hand in the browser with a synthetic floor plan picture, a DXF with double-line walls and a RoomPlan JSON.
- Rooms are rectangles; curved and slanted rooms keep their walls only. Arcs become 15 degree pieces (walls), so a round bay is many short walls.
- Tolerances (3 cm line merge, 10 cm corner join, 40 cm thickest double wall, 30 cm opening reach) suit house plans; a drawing in odd units needs the unit set right first.
- The tidy step is quadratic past a few thousand walls (corner joining is skipped above 4000, room finding above 3000, snapping above 1500).
- DXF 3D, paper space, external references and encrypted or binary files are not read. SVG `pt` sizes are not converted (the unit is asked).
- The preview recomputes on every setting change; on a Raspberry Pi 7 inch a drawing of a few thousand lines is drawn as five SVG paths, but tidying it takes a moment.

## Code

Domain (pure, `src/features/floor-import/domain/`): `floor-import.model.ts` (the measured geometry types), `dxf-parse.utils.ts` with `dxf-read.utils.ts`, `svg-parse.utils.ts` with `svg-path.utils.ts`, `svg-transform.utils.ts` and `affine.utils.ts`, `geojson-parse.utils.ts`, `roomplan-parse.utils.ts`, `import-format.utils.ts` (sniffing), `import-units.utils.ts`, `import-geom.utils.ts`, `measured-clean.utils.ts`, `measured-rooms.utils.ts`, `import-align.utils.ts`, `import-prepare.utils.ts`, `import-plan.utils.ts` (builds the new plan and the diff), `snap-walls.utils.ts`, `north.utils.ts`, `calibration.utils.ts`. The only I/O (reading the file) is `IFloorImportService` (`floor-import.service.interface.ts`, `floor-import.types.ts`, bound in `floor-import.module.ts`, implemented in `data/floor-import.service.ts`). Application: `floor-import.store.ts` (session state, nothing saved), `import-preview.selectors.ts`, `apply-import.service.ts`, `use-floor-import-file.ts`, `import-picture.service.ts`. Presentation: `floor-import-sections.tsx`, `import-file-block.tsx`, `import-review.tsx`, `import-size.tsx`, `import-mode.tsx`, `north-block.tsx`, `floor-import-layer.tsx` (the preview and the clicks, mounted in the plan's overlay layers), `import-bar.tsx`, `floor-import.css`. The shell hands the panel its slots in `src/app/_shell/floor-plan-panel.tsx`. Trace assist: `src/features/trace/domain/trace-edges.utils.ts`, `src/features/trace/application/use-trace-edges.ts`, `src/features/trace/presentation/trace-edge-snap.tsx`.

Tests mirror the domain, application and data files under `test/features/floor-import/` (parsers, cleaning, rooms, snapping, plan building, a file to plan pipeline per format, the store and the apply service, the service on real `File` objects) and `test/features/trace/domain/trace-edges.utils.test.ts`.
