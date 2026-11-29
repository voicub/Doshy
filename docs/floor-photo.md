# Photo-textured floors

Make a room's floor from a photo of the real floor.

## What you can do

- **Room inspector > Floor photo > "Use a photo of my floor..."** and the **Paint** tool (Floors) open the same three-step dialog: choose or take a photo (`capture` opens the camera on a phone), drag a square over a clean patch of floor (drag, pinch or the Zoom slider; arrow keys and + / - on a keyboard), then say how wide that square is in real life (presets 20 / 40 / 60 cm / 1 m, or type a width from 5 cm to 6 m).
- The dialog shows the patch repeated nine times, with **Even out the lighting** (removes vignette and large light gradients) and **Make it repeat without seams** (on by default).
- **Use this floor** lays it on the room (or loads the Paint brush: then click rooms). **Match the colour only** just paints the photo's average colour as an ordinary floor colour.
- A room wearing a photo shows its width in cm (editable), **Turn a quarter**, and **Remove photo**. Each is one undo step, so Remove photo is undoable. Painting any other floor over the room also takes the photo off.

## How it is stored

- Domain: `floor-photo.model.ts` (the `room.floorPhoto = { resourceId, scaleM, rotation, avg }` field and its sanitiser), `floor-photo.utils.ts` (plan operations, scale maths, crop box, texture URL), `floor-photo-pixels.utils.ts` (crop, lighting flatten, mirror-blend seamless edges, resize 256/512/1024, average colour), `floor-photo-normal.utils.ts` (luma, roughness estimate, normal map job) and `floor-photo-uv.utils.ts` (`turnUv`), all under `src/features/floor-photo/domain/`. Tests are the mirror files under `test/features/floor-photo/domain/` (tileability on synthetic wood grain and tile patterns), plus `test/features/floor-photo/data/floor-photo-resources.test.ts` (the server resource repository with floor textures).
- I/O sits behind interfaces bound by `floor-photo.module.ts` (`FLOOR_PHOTO_TYPES`): `IFloorPhotoTexturesRepository` (`data/floor-photo-textures.http.repository.ts`, the `floor-photo` resources of `/api/db/resources`), `IFloorPhotoImageService` (`data/floor-photo-image.service.ts`: open the photo, read pixels, store the texture, redraw a stored texture at a tier size) and `IFloorPhotoPlanFileUseCase` (`data/floor-photo-plan-file.usecase.ts`: `blocksFor` and `restore`).
- The built texture (PNG or WebP, at most 6 MB, 1024 px at most) is a **resource** of kind `floor-photo`, id `floor-` + the first 24 hex digits of its SHA-256, so the same texture is stored once and shared by rooms and duplicated plans. Only the cropped square is kept, never the original photo. The server validates kind, type and size (`src/features/models/data/resources.sqlite.repository.ts`).
- `src/features/plans/domain/design-fields.utils.ts` scrubs `room.floorPhoto` whenever a plan is loaded; an unusable one is dropped.
- **Plan files** (`src/features/plans/application/plan-file.service.ts`, `IFloorPhotoPlanFileUseCase`, `src/features/floor-photo/domain/plan-floor-photo-file.utils.ts`) carry the textures in a `floorPhotos` block next to `traceImage`; importing puts them back on this server (never overwriting) and a plan with an unrecoverable photo loads without it, with a plain note.

## Cost per graphics tier

| tier | floor |
|---|---|
| Eco, Light | the photo's average colour only; the picture is never fetched |
| Balanced | the texture as the floor map, at the tier's texture size |
| Detailed, Ultra | plus a normal map and a roughness estimate |

Textures load lazily, in small time slices, are shared by rooms (`src/features/floor-photo/application/floor-photo-textures.registry.ts`, keyed by resource and tier size) and freed when the last room that uses them goes (`src/features/floor-photo/application/use-floor-photo.ts`). Works in Live, Furniture and Studio (`RoomFloor.tsx`, `StudioFloor.tsx`).
