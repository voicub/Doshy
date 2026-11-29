# Scene3D (the react-three-fiber scene)

Code: `src/features/scene3d`. The canvas itself and its composition stay in `src/app/_shell/scene-3d.tsx` (shell, wave 4); this feature owns the pieces it composes: the camera rig, the building (levels, walls, openings, roofs, floors), the lighting looks, the post stack, the quality governor, frame pacing and the floating device labels.

## Layers

| layer | what | files |
|---|---|---|
| `domain` | pure functions and plain state, no React. Per frame code lives here or in `presentation`, never behind the container | `declutter.utils` (the label layout engine), `occlusion.utils`, `wall-slabs.utils`, `declutter-marker.constants`, `camera.utils` (`isOrtho`, `cameraAzimuth`), `camera-fov.utils`, `camera-yaw.utils` (the yaw state and compass maths), `look.utils` (daylight to light stops), `wall-facing.utils` (Cut-away, see `docs/cut-away.md`), `wall-camera.utils`, `wall-orbit.utils`, `level-visibility.utils`, `shell-geometry.utils`, `shell-materials.utils`, `pbr.utils`, `point-shadow.utils`, `material-file.repository.interface`, `scene3d.types`, `scene3d.module` |
| `data` | `MaterialFileHttpRepository`: the stored file of a Poly Haven material, from the owner's server or from the guest link |
| `application` | stores and hooks: `use-level` (storey context and visibility), `facing-state.store`, `iso-state.store` (Room mode), `declutter-state.store` (the Declutter switch, persisted), `use-camera-yaw`, `use-material-look`, `material-textures.runtime` (lazy texture sets, resolves the repository), `use-frame-paused`, `use-frame-watchdog` |
| `presentation` | the r3f components and their css |

## DI

One port: `IMaterialFileRepository` (`SCENE3D_TYPES.MaterialFileRepository`), bound by `Scene3dModule` in `src/core/di/container.ts`. `material-textures.runtime` resolves it when a texture set is first built (an I/O step, once per material, never per frame). Everything else in the scene is plain functions, hooks and components: the frame loop touches no container.

## The label layer (the old DeclutterLayer.tsx, 598 lines, used by ten features)

Every floating device label is a `<Marker>` (`presentation/declutter-marker.tsx`, SHARED_KERNEL: features import it). The pieces:

| file | concern |
|---|---|
| `domain/declutter-marker.constants.ts` | marker kinds, priorities and the pixel and zoom thresholds |
| `domain/wall-slabs.utils.ts` | the plan's walls as slabs for the behind-a-wall test |
| `presentation/declutter-markers.registry.ts` | the module state (live markers, what the owner opened), the DOM nodes of a marker and of a cluster, the resize observer |
| `presentation/declutter-marker.tsx` | the `Marker` component: registers itself, renders its children in its own React root |
| `presentation/declutter-gather.utils.ts` | per frame: project every marker, cull, fill the engine input, track the sight line |
| `presentation/declutter-dom.utils.ts` | per frame: write the engine's layout to the DOM (only what changed) |
| `presentation/declutter-cost.utils.ts` | dev only `window.__declutter` frame cost |
| `presentation/declutter-layer.tsx` | the one layer mounted in the Canvas: lifecycle and the frame callback |

The function bodies are unchanged by the split; only the module they sit in moved.

## Cross-feature contracts

- `domain`: `camera.utils`, `camera-yaw.utils` (`getCameraYaw`, `planDirOf`, `screenAngleOf`), `look.utils`, `pbr.utils`, `shell-materials.utils`, `point-shadow.utils`, `wall-camera.utils` (what the wall display asks of the camera).
- SHARED_KERNEL (`scripts/arch/eslint-plugin.mjs`): `declutter-marker`, `scene-html`, `post-fx`, `box-instances`, `use-level`, `facing-state.store`, `iso-state.store`, `declutter-state.store`, `use-material-look`.
- `useReducedMotion` lives in `src/core/hooks/use-reduced-motion.ts` (it was `scene/motion.ts`).

## Legacy imports that remain (warnings)

Levels composes `Dust`, `HeatMap`, `LiveLayers`, the opening mesh `Shafts` and `Stream` and the post stack `Godrays`: features of wave 3. When they move, give `Levels`, `OpeningMesh` and `PostFx` slots filled by `Scene3D` instead of importing them. Also `walkStore`, `light`, `useLive`, `graphicsUi`, `recover`, `wall` (events) until their owners move (the guest model download is `IGuestApiClient` of the guests feature, injected into the material file repository).

## Tests

`test/features/scene3d`: domain (engine, occlusion, wall slabs, facing rule, level rule, camera, look, point shadows, shell geometry and materials, pbr cache), application (declutter store, facing state, texture runtime on a fake repository), data (the HTTP repository on a stubbed fetch), presentation (marker gather and layout on stand-in DOM nodes, HUD inset, frame cost).
