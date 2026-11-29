# Cars

The cars of the catalogue (80+ models, `docs/cars-design.md` for their per-model design data) are drawn as procedural bodywork, or as a real model the owner imported from Sketchfab. The code lives in `src/features/cars/`.

## Layers

| layer | what |
| --- | --- |
| `domain/` (pure) | the car table and designs (`cars.utils.ts`, `cars-data.constants.ts`, `cars-design*.ts`), the geometry builders (`car-geometry.utils.ts` and its frame, ends, surf, trim, wheels, builder and profile parts), the real-model maths (`car-models.utils.ts` fitting and credits, `car-optimise.utils.ts` triangle budgets and GLB packing, `car-curated.utils.ts`, `car-paint-map.utils.ts`, `car-template.utils.ts`, `car-model-plate.utils.ts`), the number plate (`plate.utils.ts`, `plate-draw.utils.ts`, `plate-fit.utils.ts`) and the automatic-model rules (`car-auto.utils.ts`) |
| `domain/` (contracts) | `ICarImportClient` (the server's model library routes), `ICarImportUseCase` (prepare and keep a downloaded model), `FinderError`, symbols in `cars.types.ts`, `cars.module.ts` |
| `data/` | `CarImportHttpRepository` (`/api/models/search`, `import`, `auto`, `status`), `CarImportUseCase` (read, optimise, measure and keep the model through `IModelStore` of the models feature) |
| `application/` | `car-model.store.ts` (which catalogue car uses which real model, persisted in the `settings` document), `car-auto.store.ts` (the background jobs of "use a real model automatically"), `car-auto-watch.runtime.ts` (starts them when a car is placed), `plate-fit.store.ts` (plate placement remembered per model), `plate-edit-state.store.ts` (inspector and scene tell each other which plate is edited), `use-car-finder.ts` (the search, download and fit steps) |
| `presentation/` | the r3f meshes (`car-mesh`, `car-model-mesh`, `car-plate`, `car-ev-ring`), the inspector sections (`car-paint`, `car-real-model`, `plate-fit-panel`), the finder dialog, the credits and the token card |

Pure builders stay plain functions: the per-frame code never goes through the container. The container is used at the I/O boundaries only (`ICarImportClient`, `ICarImportUseCase`, `IModelStore`, `IModelTemplates`).

## Contracts other features rely on

- Domain: `cars.utils.ts` (`CarSpec`, `carSpec`, `isCarKind`, paint and finishes), `cars-data.constants.ts` (`CAR_TABLE`), `car-models.utils.ts` (`ALSO_SOLD_AS`, `GENERATIONS`, `CarModelEntry`), the plate files, `car-geometry.utils.ts` (`carTopView`).
- Shared kernel (`scripts/arch/eslint-plugin.mjs`): `car-model.store`, `plate-edit-state.store`, `plate-fit.store`, and the pieces the catalog drawer, the furniture inspector, the energy flow and the shell embed (`car-auto`, `car-credits`, `car-model-finder`, `car-model-mesh`, `car-paint`, `car-real-model`, `plate-fit-panel`, `real-model-badge`, `car-ev-ring`).

## Behaviour that must not change

Saved plans only keep the catalogue car id, plus the car's own paint, finish and plate params (`plateFront`, `plateRear`). A plan opened without the real-model mapping or the model file draws the built-in car. The persisted settings documents are `housey-car-models` (version 1) and `housey-plate-fits`; both are re-checked on every load.

## Tests

`test/features/cars/`: the pure builders and real-model maths (domain), `CarImportHttpRepository` on a stubbed `fetch`, `CarImportUseCase` on a fake model store, the stores on fakes (`car-import.client.fake.ts`, `car-import.usecase.fake.ts`, `FakeModelStore`) and the module bindings.
