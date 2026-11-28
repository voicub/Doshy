# Models: imported 3D models and the file store

Everything about 3D model files and the other files Doshy keeps next to the plans: finding real models on Sketchfab, importing them, keeping them (browser and server), reading them into the scene. Code: `src/features/models`.

## What is where

| Layer | Files |
|---|---|
| `domain/` | Types and refusals (`model-library.model.ts`, `model-library.errors.ts`), pure logic (`model-license.utils.ts`, `sketchfab-search.utils.ts`, `glb.utils.ts`, `model-rank.utils.ts`, `model-load.utils.ts`, `resources.utils.ts`), interfaces and DI symbols (`models.types.ts`), modules (`models.module.ts` for the browser, `models.server.module.ts` for the server) |
| `data/` | `sketchfab.gateway.ts` (search and download over an injected network), `model-library.usecase.ts` (rate limits, request checks, the automatic pick), `resources.sqlite.repository.ts` and `resources.usecase.ts` (the file store), `model-server.http.repository.ts`, `model-cache.indexeddb.repository.ts`, `model-pending.local-storage.repository.ts` (the browser side) |
| `application/` | `model-store.service.ts` (`IModelStore`), `model-templates.service.ts` (`IModelTemplates`), `model-thumb.utils.ts` |

Routes are thin shells: `src/app/api/models/{search,import,auto,status}` call `IModelLibraryUseCase`, `src/app/api/db/resources` and `[id]` call `IResourcesUseCase`. URLs and replies did not change.

## Sketchfab (server only)

- Only models under CC0, CC BY and CC BY-SA are ever shown or imported; everything else (NC, ND, Standard, Editorial, unknown) is dropped in `shapeSearch` and again in `ISketchfabGateway.download`. Every import carries its attribution line (`attributionLine`), kept with the model.
- Downloads need the owner's own `SKETCHFAB_TOKEN` (`.env.local`); search does not. The token is read on every use (`SketchfabEnv`), is sent only to `api.sketchfab.com`, and is never in a reply. The signed download link is fetched without it, over https, only from Sketchfab or Amazon/CloudFront hosts, never following a redirect, and capped at 60 MB.
- The downloaded file is validated and cleaned on the server (`glb.utils.ts`): a zip is read with limits (entries, total size), a `.gltf` is packed into a `.glb` that points at nothing outside itself, compression this app cannot read is refused, and cameras, lights, animations and extras are removed.
- Rate limits live in `ModelLibraryUseCase`: 60 searches, 6 downloads and 12 automatic picks per minute for the whole server. A refusal is a `Failure` (`{ status, error: { code, message, steps? } }`), replied as `{ error }`.
- `auto` picks the best model for a catalogue car (`model-rank.utils.ts`): it searches under the full name, the plain name and regional names, ranks the hits, downloads the best and, when that one cannot be used, the next best (three tries). The result header `x-housey-model` stays under about 6000 characters (thumbnails go first).

## The file store (`/api/db/resources`)

One table (`resources`, with the contents shared in `blobs`) keeps what the browser sends as files: 3D models (`model`), custom pieces (`piece`), plan pictures (`image`), city models (`city`), floor textures (`floor-photo`), Poly Haven lighting pictures (`hdri`) and textures (`material`). `checkNewResource` (pure) decides what may be stored: id `^[A-Za-z0-9_-]{1,64}$`, the types each kind takes, 25 MB per file (6 MB for a floor texture, checked by its first bytes), 500 MB in all, details (`meta`) a JSON object of at most 8 KB. The same contents under another id are stored once. Reading a file answers with its content hash as ETag and `Content-Security-Policy: sandbox`; `?h=<hash>` pins the URL for a year.

`IResourcesRepository` (SQLite, takes a `DbScope`) is the port; the functions on an open connection (`putResource`, `getResource`, ...) in `resources.sqlite.repository.ts` stay exported for the legacy code that holds a connection (guest handlers, the Data panel numbers) until it migrates.

## In the browser

- `IModelStore` keeps a model in this browser (IndexedDB `housey-models`) and in the database; a model saved while the server is away is queued in `localStorage` (`housey-db-pending`) and sent by `retryPending`; models that exist only in IndexedDB are sent once by `syncModels`. A guest page reads models from its link's own route and never keeps them. The plan sync engine reaches `retryPending` and `syncModels` through `DB_TYPES.PendingUploads`, bound to the same service.
- `IModelTemplates` parses a stored model once for all placed copies (`acquire` / `release`, freed 1.5 s after the last piece leaves), hands over a template parsed for an import (`prime`) and renders the catalog thumbnail. three.js is loaded on first use, so pages that only resolve the container (the phone dashboards) do not download it.
- Pure helpers other features use directly: `parseModel`, `disposeTemplate`, `instanceOf` (`model-load.utils.ts`), `Template` (`model-template.model.ts`), `SearchHit` and friends (`model-library.model.ts`), `toBase64` / `fromBase64` (`src/core/utils/base64.utils.ts`).

## Contracts for other features

`IModelStore` and `IModelTemplates` (resolve with `getInjection` and `MODELS_TYPES.ModelStore` / `ModelTemplates`), `IResourcesUseCase` (server), `MAX_TOTAL_BYTES`, `MAX_RESOURCE_BYTES`, `ID_RE` (`resources.constants.ts`), `gltfZipToGlb` and `validateGlb` (`glb.utils.ts`, used by the Poly Haven download), `tokenBucket` (`src/core/utils/token-bucket.utils.ts`, now core).

## Tests

`test/features/models`: the Sketchfab gateway on a fake network (`sketchfab.harness.ts`), the use cases on fakes (`FakeSketchfabGateway`, `FakeResourcesRepository`), the SQLite repository on a temporary database, the browser services on fakes (`FakeModelCache`, `FakeModelPendingQueue`, `FakeModelServerClient`, `FakeModelStore`) and the pure helpers.
