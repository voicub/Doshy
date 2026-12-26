# Model sources: the libraries the finder searches

"Find a model" (My pieces, "Use a real model for this piece, light or curtain") searches several free 3D libraries from one dialog and imports what you pick through ONE pipeline: a server side download with size, zip and GLB checks and cleaning, the browser optimiser with the quality tier caps and the budget meter, My pieces, the swap flows, and the credit that stays with the piece. This page says which libraries are in, which were left out and why, what each one's terms ask of us, the keys, the limits and the safety measures. How the finder itself works (scores, optimiser, budgets, credits dialog): [models.md](models.md). Research done on 2026-12-26; every link below was read that day.

## What is in

| Source (chip) | Key | Licences shown | What it is good for | API we use |
|---|---|---|---|---|
| Sketchfab | your own token for downloads (searching works without) | CC0, CC BY, CC BY-SA | the biggest library: furniture, doors, lamps, real world objects | `api.sketchfab.com/v3`, unchanged |
| Poly Haven | none | CC0 | about 500 careful models: furniture, lamps, plants, props | `api.polyhaven.com`, through the existing client ([polyhaven.md](polyhaven.md)) |
| Poly Pizza | a free key | CC0, CC BY | thousands of low poly models, including Kenney and Quaternius pieces | `api.poly.pizza/v1.1`, files on `static.poly.pizza` |
| Smithsonian | none | CC0 | museum objects scanned in 3D (chairs, tables, beds, vases): heavy files | `3d-api.si.edu/api/v1.0/content/file/search` |
| Khronos samples | none | CC0, CC BY 4.0 (per model) | the glTF sample models that make sense as home objects: a small clean set | a curated index of files on `raw.githubusercontent.com` |
| NASA | none | public domain (US government work) | spacecraft and rovers from NASA 3D Resources | the repository's file listing on `api.github.com`, files on `raw.githubusercontent.com` |
| From a link | none | the licence you confirm | one direct `.glb`, `.gltf` or `.zip` link, or a page of Poly Haven, Poly Pizza or Smithsonian | any public https host (owner only) |
| From my computer | none | the licence you confirm (default: "My own file") | your own models and files you downloaded elsewhere: a `.glb`, a `.gltf` with its `.bin` and pictures (selected together, or a whole folder) or a `.zip` | `POST /api/models/file` on this server, owner only, no network call out |

"All" searches every library above except From a link and From my computer, in parallel, each under its own 8 second limit. A library that fails, times out or has no key yet shows a note next to the results of the others; it never empties the list.

## The candidates and the decisions

| Candidate | Decision | Why (links read) |
|---|---|---|
| Poly Haven models | use | CC0 assets; the API is free, no key, commercial use allowed. Terms ask for a User-Agent that names the app and a visible mention that the content comes from Poly Haven ([API terms](https://github.com/Poly-Haven/Public-API/blob/master/ToS.md), [llms.txt](https://polyhaven.com/llms.txt), [about the API](https://polyhaven.com/our-api)); the site's own terms forbid scraping, so only the API is used |
| Poly Pizza | use, key needed | official API v1.1 with a free key from [poly.pizza/settings/api](https://poly.pizza/settings/api) ([OpenAPI spec](https://poly.pizza/apispec/v1.1.yaml), [docs](https://poly.pizza/docs/api/v1.1)); CC0 and CC BY models; the spec says CC BY needs the attribution text with its links, that the key must also be sent to `static.poly.pizza` (so thumbnails and files go through this server) and that keys belong on a server. Hosts Kenney and Quaternius models, which is how those two are covered |
| Smithsonian Open Access 3D | use, keyless | the 3D API answers without a key and every file is released under Open Access ([3d-api docs](https://3d-api.si.edu/api-docs), [Open Access](https://www.si.edu/openaccess)). The usual metadata API (`api.si.edu` through an api.data.gov key, [docs](https://edan.si.edu/openaccess/apidocs)) is NOT needed, so there is no `smithsonian_key` option. The files named `Download3D` as a GLB or a glTF zip are used (a plain GLB first, a Draco compressed one when it is all there is: the browser decodes it); the USDZ and OBJ ones are not readable here and are counted as "hidden: format not supported" |
| NASA 3D Resources | use, keyless | [nasa/NASA-3D-Resources](https://github.com/nasa/NASA-3D-Resources) lists 257 `.glb` files (and STL, OBJ, ...). NASA content is generally not subject to copyright in the United States; NASA should be acknowledged and must not be implied to endorse anything ([usage guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/), [3D Resources](https://science.nasa.gov/3d-resources)). The listing is read from the GitHub API (60 requests an hour without a login: cached for a day). Space themed, so mostly decoration |
| Khronos glTF-Sample-Assets | use, keyless | [KhronosGroup/glTF-Sample-Assets](https://github.com/KhronosGroup/glTF-Sample-Assets) has per model licences in each README; only models that are purely CC0 or CC BY 4.0 are in the curated index (the rest, such as other CC variants or licence references, are left out and listed in `khronos-index.constants.ts`) |
| Kenney | skip as its own chip | CC0 game assets, but only distributed as zip packs of OBJ, FBX and glTF files on [kenney.nl](https://kenney.nl/support) (no machine readable index, no API, the site refuses automated page reads). Kenney models are on Poly Pizza, so they are searchable there |
| Quaternius | skip as its own chip | packs of FBX, OBJ and Blend files on [quaternius.com](https://quaternius.com/); new releases use the Quaternius Asset License, which forbids redistributing the assets ([licence](https://quaternius.com/license.html)); older CC0 models are on Poly Pizza |
| BlenderKit | skip | every call needs the owner's logged in API key and the files are Royalty Free or CC0 under their own licence terms with no machine readable CC0 only filter we could trust ([API](https://github.com/BlenderKit/bk_client/blob/main/client/docs/API.md), [licences](https://www.blenderkit.com/docs/licenses)); the Blender add-on flow is its intended use |
| CGTrader, TurboSquid (free) | skip | CGTrader's API is a partner API with a request form for an OAuth key, built to buy and sell models ([developers](https://www.cgtrader.com/developers)), and its general terms restrict automated use; no public free licence filter |
| Objaverse | skip | a research dataset of mixed licences without a search API; a per object licence check would mean downloading metadata for millions of objects ([objaverse.allenai.org](https://objaverse.allenai.org/), [objaverse-xl](https://github.com/allenai/objaverse-xl)) |
| Free3D, 3D Warehouse | skip | no public API and their own licences |

## Terms we follow, per source

| Source | User-Agent | Credit shown | Caching and limits |
|---|---|---|---|
| Sketchfab | token only to `api.sketchfab.com`, signed download link fetched without it | "Downloadable models are provided by Sketchfab" with a link, only while Sketchfab is in view; every model keeps author and licence | 60 searches and 6 downloads a minute for the server |
| Poly Haven | `Doshy/<version> (+https://github.com/voicub/Doshy; ...)` | "Powered by Poly Haven" with a link while Poly Haven is in view; CC0 needs no credit for the files | listing kept in memory for 6 hours, files kept on disk (bounded), preview pictures cached; every call that leaves the machine goes through the request guard ([polyhaven.md](polyhaven.md)) |
| Poly Pizza | same, plus the key in `x-auth-token` | "Models provided by Poly Pizza" while in view; for CC BY the exact version, author and links are kept with the piece | pages of 32, one request per search word (at most 2), key only ever sent to `api.poly.pizza` and `static.poly.pizza` |
| Smithsonian | same | "Smithsonian Open Access, 3D models from the Smithsonian Institution" while in view | the API is labelled alpha: small pages (400 rows), results grouped per model |
| Khronos samples | same | the Khronos credit line while in view; each model keeps the author named in its README and its licence | no search request at all (a built in index); one file download per import |
| NASA | same | "Models from NASA 3D Resources; NASA does not endorse this app" while in view | listing cached for 24 hours in memory |
| From a link | same | what you typed: name, author, licence; you must tick "I may use this file" | owner only |
| From my computer | none (no request leaves this server) | what you typed, or for the default licence "My own file" the sentence `"Name" is the owner's own file.`; you must tick "I may use this file" | owner only, 100 MB a file, 12 files a minute for the server |

## Keys

Only two things need a key from you, both optional:

| What | Where to get it | Where it goes |
|---|---|---|
| Sketchfab API token (downloads from Sketchfab, and the car models) | [sketchfab.com/settings/password](https://sketchfab.com/settings/password) | add-on option "Sketchfab API token", or `SKETCHFAB_TOKEN=...` in `.env.local` |
| Poly Pizza API key | [poly.pizza/settings/api](https://poly.pizza/settings/api) (free account, create an app, copy its key) | add-on option "Poly Pizza API key", or `POLY_PIZZA_KEY=...` in `.env.local` |

Keys are read on the server on every use (so a key added later works after pressing "Check again", the add-on needs a restart to pass a changed option to the server), are sent only to their own library's hosts, and are never written to a reply, a log, an error message or the browser. A source that needs a key and has none shows an "Add a key" badge on its chip and the steps above in the dialog.

"From a link" is off on a public copy (`DOSHY_GUEST_ONLY=1`) and can be turned off anywhere with `DOSHY_MODEL_LINKS=off`. "From my computer" needs no key and no outside host; on a public copy the request gate answers 404 to `/api/models/file` like every other owner route.

## Quick filters at each library

Sketchfab keeps its categories ([models.md](models.md)). The others map the same chips to their own categories or words (`src/features/models/domain/model-source-filters.utils.ts`; a chip with words matches ANY of them; a library with no entry is searched by the typed words only, and a chip alone finds nothing there):

| Chip | Poly Haven | Poly Pizza (category number) | Smithsonian words | Khronos words |
|---|---|---|---|---|
| Doors | door | door | door | none |
| Windows | window | window | window | none |
| Sofas | category seating, sofa or couch | 4 Furniture and Decor, sofa or couch | sofa, settee | sofa, couch |
| Beds | bed | 4, bed | bed | none |
| Tables | category table | 4, table | table | table |
| Chairs | category seating | 4, chair | chair | chair |
| Kitchen | kitchen, stove, fridge, oven, sink | 4, kitchen | kitchen | bottle, kitchen |
| Lamps and lights | category lighting | 4, lamp or light | lamp, lantern | lamp, lantern, light |
| Stairs | stairs, staircase, ladder | stairs | stair | none |
| Plants | category plants | 6 Nature, plant | plant, flower | plant, flower, vase |
| Curtains and drapes | curtain, drape | curtain | curtain | none |

NASA has no home categories: typed words only.

## Formats and what is hidden

The import pipeline reads binary glTF (`.glb`), a `.gltf` with everything embedded and a zip of a `.gltf` with its files, and reads the compression exporters use for small files: **Draco** geometry and **meshopt** geometry are decoded in the browser (see "Compression" below), WebP pictures are read by the browser itself; only **KTX2** pictures are refused, with a plain sentence. FBX, OBJ, STL and USDZ are not converted (no converter ships in the repo and none is added). A library result whose only formats are those is left out and counted: the finder says "12 results hidden: format not supported". Today that is mostly Smithsonian models with only a Draco file.

## Compression: what the import reads

Exporters shrink files with compression and list it in the file's `extensionsRequired`. IKEA's product models (glTF-Transform 4), many Sketchfab downloads and about half of NASA's files declare Draco and WebP. The server never decodes anything: `validateGlb` checks the structure, the browser decodes (`model-loader.utils.ts`, the one place a glTF becomes a three.js scene).

| In the file | Read? | How |
|---|---|---|
| `KHR_draco_mesh_compression` (Draco geometry) | yes | the decoder of the `three` package (WebAssembly in two web workers), its two files served by this app from `public/draco/` (with Draco's Apache-2.0 licence next to them), loaded only for a file that declares it |
| `EXT_meshopt_compression` / `KHR_meshopt_compression` | yes | three's meshopt decoder (a 29 KB module with the WebAssembly inline), loaded only for such a file |
| `EXT_texture_webp` (WebP pictures) | yes | the browser decodes WebP (Chrome, Firefox, Edge, Safari 16 and later); the optimiser stores opaque pictures as JPEG and pictures with transparency as PNG, so a stored model is readable everywhere |
| `KHR_texture_basisu` (KTX2 pictures) | no | they are transcoded to graphics card formats, which the optimiser can neither shrink nor re-encode; the refusal says "export it again with PNG, JPEG or WebP pictures" |

A compressed model is never stored as it came: the finder's import always re-saves the optimiser's plain output, so the scene, a guest page and the thumbnails never need a decoder. A model whose decoder cannot load or decode says "This model's compressed geometry could not be decoded: ..." with what failed. The decoder files are copies of `three/examples/jsm/libs/draco/gltf`; a test fails when they differ after a three upgrade (copy them again).

## The download guard (SSRF)

Every network call of a source goes through one guarded fetch (`src/features/models/data/safe-fetch.service.ts`, pure checks in `src/features/models/domain/safe-url.utils.ts`):

- https only, no user name or password in the address, no port but 443, an address no longer than 2000 characters.
- Library calls name their hosts (an allow list per source); "From a link" accepts any host but only PUBLIC addresses: private, loopback, link local (including the cloud metadata address 169.254.169.254), carrier grade NAT, multicast, reserved, documentation and unique local ranges are refused, IPv4 mapped IPv6 addresses are judged by the IPv4 inside, and odd spellings (`2130706433`, `0x7f000001`, `127.1`) are normalised first.
- DNS rebinding safe: the name is resolved once, every returned address must be public, and the connection is made to the address that was checked.
- Redirects are followed by hand and every hop is checked again (a library call follows none; a link follows at most 3, never to http, never to a private address); the caller's headers (a key) are dropped on any redirect to another host.
- A byte cap while reading (100 MB, 60 MB for the larger archives of a library), a time limit, and the type is decided from the bytes (the GLB, zip or glTF magic), never from the name or content type the server claimed. The bytes then go through the same `glb.utils.ts` validation and cleaning as every other import.
- The routes refuse cross site requests (403), a non JSON import body (415), an oversize body (413) and too many downloads (429); links have their own smaller rate limit.

## From my computer

A fourth kind of source that is not a library: files the owner already has. The finder's **From my computer** chip (and a file dropped on the app, [models.md](models.md)) takes a `.glb`, a `.gltf` (with its `.bin` and pictures selected together, or the whole folder) or a `.zip` (a glTF zip as Sketchfab hands out). Nothing leaves this Doshy: the browser sends the file to `POST /api/models/file` and the route runs the same `buildImport` as every download (magic bytes decide the type, zip limits, one `.glb` that points at nothing outside itself, compressed meshes and pictures refused with the compression named and "export it again without compression", cameras, lights, animations and extras removed), then the same browser optimiser, budget meter, My pieces, swap flows and credits.

- **Credit**: name (from the file name), made by (optional for your own file, required for CC BY and CC BY-SA), licence (My own file, CC0, CC BY, CC BY-SA, Public domain, Other with its words), author and source links (https, optional) and the box "I may use this file", which is required. The piece keeps `source: { type: 'file', id: <first 16 hex of the file's SHA-256>, ... }`, so the same file added twice is one entry in the credits. The credits dialog lists it under "Models from my computer".
- **Limits**: 100 MB for the file (or the files of one glTF together), the same cap as every download (`MAX_LOCAL_BYTES` in `model-file.utils.ts`), refused in the browser with the size in the sentence and by the route with 413 whatever the browser says (an announced length over the cap, and a streamed body without one, both measured). What is stored is the optimiser's result, at most 25 MB (`MAX_RESOURCE_BYTES`): a model that is still bigger after shrinking is refused with "choose Light detail or export it with smaller textures".
- **Several files**: the browser reads the `.gltf`, finds every `.bin` and picture it names (the same path first, else the same file name, any letter case) among the chosen files, and packs them into one stored zip (`storedZip`, CRC-32 computed in slices) that the server already knows how to read. A file that was not chosen is named in the error. Hidden files, `__MACOSX` and the pictures or documents a folder holds that the `.gltf` does not use are ignored.
- **Safety**: the route is a normal owner route: cross-site 403, not `application/octet-stream` 415, over the cap 413, an incomplete credit 400 (answered before the body is read), a file that is not a model 422, more than 12 a minute 429. A guest-only copy answers 404.

## Adding a library

1. Read its terms and write the decision in the table above.
2. One file `src/features/models/data/sources/<id>.source.ts` implementing `IModelSource` (`src/features/models/domain/model.source.interface.ts`): search maps the library's answer to `ModelHit`, drops what is not reusable, counts what is not importable as `hidden`; download fetches with `ISafeFetch` and finishes with `buildImport` (`model-import-build.utils.ts`).
3. Add its facts to `MODEL_SOURCES` (`model-source-info.utils.ts`; "From a link" and "From my computer" are the two entries that are not searchable libraries, `SearchSourceId` leaves them out), its chips to `model-source-filters.utils.ts`, its id to `ModelSourceId`, bind it in `models.server.module.ts`, and (when its credit needs a new `PieceSource` type) extend `cleanSource` in `custom-catalog.utils.ts`.
4. A test with a stubbed `ISafeFetch` (`test/features/models/data/safe-fetch.fake.ts`): search, licence, pagination, key handling, download, failures.

## Order of results and the Smithsonian size

A merged search orders hits by text relevance first (typed words in the title: exact word, then prefix, then part of a word, then tags; a hit that matches nowhere goes last), then the quality score, then libraries take turns inside each relevance band so none floods the grid (`model-source-rank.utils.ts`). The Smithsonian only has big scans, so its hits are never hidden by the triangle limit; the card says "Large model: the optimiser will shrink it". Every other library keeps the limit.

## NASA: a known limit

About half of the `.glb` files in NASA 3D Resources use Draco compression. They are decoded in the browser like any other model (before the Draco decoder existed they were refused and remembered as "hidden"; that memory is gone), so nothing in the NASA list is left out for its compression.

## What was verified (2026-12-26, in a throwaway copy of the tree on its own port and database)

Real, read only, polite calls: Poly Haven (search "chair" and "lamp", two CC0 models downloaded through the server route, one imported into My pieces, placed, credited; a lamp swapped for a real model through "Use a real model for this light"), Smithsonian (search, a 8.4 MB CC0 GLB downloaded and cleaned, thumbnails), Khronos (Lantern imported through the dialog and credited), NASA (listing, thumbnails, the Draco refusal and the "hidden" learning), "From a link" (a real raw GitHub GLB imported; private and odd addresses, ports, credentials and an unconfirmed box refused; page links of a library resolved). Screenshots at 1366 x 768 and 390 x 844 were looked at: source chips, results, the key needed state, the link form, the credits dialog.

Not verified against the real service: Poly Pizza (no key was available: stubbed fixtures only) and Sketchfab (never called on purpose; in the browser run its API address was pointed at a local stub). The Smithsonian model page link falls back to the 3d.si.edu home page because that site refuses automated reads.
