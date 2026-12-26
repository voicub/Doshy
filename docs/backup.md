# Backup and move

**Tools > Manage > Backup and move** puts your library into one zip (**Export everything**) and reads such a zip into another Doshy (**Import everything**). It exists for one job: moving what you built on a dev server (port 3000, a Docker copy) into the Home Assistant add-on, or the other way round. The add-on's 3D cards show "MISSING: <model> IMPORT IT IN MY PIECES" for every imported model until the pieces and model files are in the add-on's own database, and only a single plan could be copied before.

It is not the database backup of the Data panel (`GET`/`POST /api/db/backup`, [database.md](database.md)): that copies the whole SQLite file, secrets included, and **replaces** the database. This bundle is a readable, partial, mergeable export that never carries a secret and, by default, never overwrites anything.

## The bundle

`doshy-backup-YYYYMMDD-HHMM.zip` (the server's local time). Plain zip, "store" method (nothing is compressed: models and pictures already are), CRC-32 on every file, UTF-8 names, no encryption. It opens with any zip tool.

| file | holds |
|---|---|
| `README.txt` | what the zip is, what it holds, how to use it |
| `manifest.json` | `app: "doshy"`, `format` (1), `appVersion`, `createdAt`, `include` (the parts), `counts` |
| `dashboards.json` | the identity of each plan: id (of the source database), name, icon, colour, description, `home`, order, `thumb` (base64 WebP) |
| `plans.json` | per plan (`dashboardId` joins the file above): the working plan with its `format` and `rev`, its `view` (the settings row `housey-plan.<id>`), and its saved versions |
| `mobile-dashboards.json` | mobile dashboards: name, icon, columns, `planId` (a plan id of `dashboards.json`), tabs, layout, style, motion, accent, density, view, look |
| `settings.json` | the preferences (a whitelist, below) |
| `resources/index.json` | every stored file: `id`, `kind`, `name`, `mime`, `hash`, `size`, `meta`, `createdAt` |
| `resources/<hash>` | the file, named by its SHA-256 (a file shared by several resources is stored once) |
| `resources.csv` | `kind,name,mime,size,hash` for looking at the list in a spreadsheet (a name that starts like a formula gets a leading apostrophe) |

Vocabulary: the UI says **plan**, the code and the first two files say **dashboard** (`dashboards` is the identity row, `plans` the documents; [database.md](database.md)). "Dashboards" in the export dialog means the **mobile** dashboards.

### What is included

The dialog has one checkbox per part and shows the size of each first (`GET /api/backup/estimate`, worked out from sizes in the database without reading a plan or a file).

| part (`include=`) | what goes in |
|---|---|
| `plans` | every plan (not deleted): identity, working plan, view settings, thumbnail, home flag, and the **saved versions** ("Save version now"), newest 10 per plan. The **automatic history is left out** (up to 30 snapshots per plan, written every few minutes while editing): it is a safety net of the machine it was made on, and with it a bundle could be many times bigger. A restored plan keeps its saved versions and starts a new automatic history. Plan files over 5 MB cannot exist (the server refuses them), so a plan always fits. |
| `pieces` | the `piece` resources: My pieces, ids exactly as they are (`my_...`) |
| `models` | the `model` resources: imported 3D files (also the car models), ids exactly as they are |
| `pictures` | `image` (plan pictures), `city`, `floor-photo` (floor textures), `hdri`, `material` (Poly Haven) |
| `mobile` | mobile dashboards |
| `preferences` | the whitelisted settings rows |

Credits and sources of imported models (`sketchfab`, `polyhaven`, `polypizza`, `smithsonian`, `nasa`, `khronos`, `url`, `file`) travel with the pieces, so they survive export and import. A model added from your own computer (the finder's From my computer, or a file dropped on the app) is a normal `model` resource and goes with the others.

### What is never included

Home Assistant connections (`ha_connections`: addresses, encrypted tokens, the key in `doshy.key`), guest links (token hashes, PIN hashes), `HA_TOKEN`, `SKETCHFAB_TOKEN`, `POLY_PIZZA_KEY`, any API key, the `events` calendar, the daily backups, and the automatic plan history. A plan's link to an extra Home Assistant (`ha_connection`) is not carried: an imported plan shows the main home. Settings are exported from a whitelist, so a new setting is **not** exported until it is added to the list; a whitelisted value that carries a key named like a secret (`token`, `secret`, `password`, `api key`, `authorization`, `bearer`, `credential`, `cookie`) is dropped too.

The whitelist (`src/features/backup/domain/backup-settings.utils.ts`): `housey-sky`, `housey-paint`, `housey-declutter`, `housey-live-layer`, `housey-ambient`, `housey-alerts`, `housey-heatmap`, `housey-measure`, `housey-walk`, `housey-thermal`, `housey-lighting`, `housey-custom` (starred catalog pieces), `housey-recent`, `housey-car-models`, `housey-plate-fits`, `housey-energy`, `housey-occupancy`. Left out on purpose: runtime memory (`housey-anomaly`, `curtain-automation`, `housey-routines`, `housey-advisor-reminders`), settings tied to one Home Assistant's entities and people (`housey-health`, `housey-presence`, `housey-pressure`), `housey-plan.<id>` (a plan carries its view in `plans.json`: plan ids differ between databases) and `housey-overlay-layers` (keyed by plan id). The quality tier and the theme are kept by each browser (localStorage), not in the database, so no export can carry them.

## Routes

All behind `http.handle` (same-origin check, rate limit, the request's database scope, so `X-Housey-Test` works as on every `/api/db/*` route), in `src/app/api/backup/`.

| route | |
|---|---|
| `GET /api/backup/estimate` | `{ estimate: { parts: { plans, pieces, models, pictures, mobile, preferences: { count, bytes } }, baseBytes, limit } }` |
| `GET /api/backup/export?include=plans,pieces,models,pictures,mobile,preferences` | the zip, `content-type: application/zip`, `content-disposition: attachment`. 400 for an empty or unknown `include`; 413 when it would pass 1.5 GB (the size is known exactly before the first byte, and the route sets `content-length`; Next's server sends a streamed body chunked, so a browser shows no progress bar). Built as a Node stream: each file is read from SQLite when its turn comes and written in pieces of at most 1 MiB, and the next one is only read when the socket has taken the last, so memory holds one file (25 MB at most) plus the plan text. Counts as a heavy request. |
| `POST /api/backup/import?step=preview` | the zip as the raw body (`application/zip`; 415 otherwise), streamed to a temp file, never read into memory. Answers `{ preview }` (below) with a `stageId`. Counts as a heavy request. |
| `POST /api/backup/import?step=apply` | `{ stageId, mode: "add" \| "replace" }` (1 KB at most, 413 over). Answers `{ result }`. 404 `gone` when the upload expired or was already applied; 409 `no_room` when the preview's blockers apply to this mode. Counts as a heavy request. |
| `POST /api/backup/import?step=discard` | `{ stageId }`: forget an upload |

Rate limits: heavy requests are 3 a minute (shared with the database backup import): an export is one, an import is two (preview and apply). The upload cap of this route is 1.5 GB (`MAX_BUNDLE_BYTES`); every other route keeps its own, smaller cap and the 415, 413 and 400 refusals of `http` are unchanged. `next.config.ts` raises `experimental.proxyClientMaxBodySize` to 1536 MB for it (Next buffers a request body up to that size when a proxy file exists, see [database.md](database.md); the setting is global, the routes enforce their own limits).

A staged upload is `<random 128 bit id>.zip` in `<tmp>/doshy-backup-stage/` (mode 0700, file 0600). The id is matched against `^[0-9a-f]{32}$` before it becomes a path. A staged file is removed when applied, discarded, when a preview of it fails, and after 30 minutes (a timer, and a sweep at the start of every import request).

## Import: preview, then apply

**Preview** validates the zip and changes nothing: the zip limits and names (below), the manifest (unknown `format` above 1 is refused with "made by a newer version of Doshy"), the JSON files with hand written validators (no Zod; each says which file and what is wrong), the type of every file for its kind, its size, and for a 3D model the first bytes (`glTF`, or `{` for a glTF JSON). Then it says what Apply would do: the plans (new, or a name that exists and what "Add" would call it), pieces, models and pictures (new, already here, same id but another file, skipped), mobile dashboards, preferences (fresh keys and keys already set), custom pieces a plan uses that neither the bundle nor this Doshy has (`missingPieces`), models the bundle's pieces point at that nobody has (`missingModels`), what was ignored (files that are not part of the format, `ha_connections.json`, `guest-links.json`, settings off the whitelist, listed files that are missing), and blockers (no room for the plans, the mobile dashboards or the files). Preview and Apply decide with the same code (`backup-merge.utils.ts`), so the preview cannot promise more or less than Apply does.

**Apply** takes a mode. Everything is written in **one transaction**: any refusal (a file that fails the database's own check, a checksum that does not match, no room, a plan the server will not keep) rolls back every plan, file, dashboard and setting, and the uploaded zip stays so another mode can be tried. It runs synchronously on the shared connection, so nothing else can write between its start and its commit (it blocks the server for the time it takes: a few hundred milliseconds for a library like the one measured below). The repositories of the plans, models and mobile features do the writing, so their rules (24 plans, 24 mobile dashboards, 25 MB a file, 500 MB of files, names, resource checks) hold. A transaction inside a transaction is a savepoint (`tx` in `src/core/services/db/sql.utils.ts`).

| | **Add what is missing** (default) | **Replace what is in the bundle** |
|---|---|---|
| plan | matched by **name** (ignoring case: a plan id is only a counter of one database). A taken name arrives as a new plan with a number ("Home 2", like the plan import); the home plan does not change | the plan with that name gets the bundle's working plan (the plan it replaces is kept first as the version "Before overwrite"), identity, thumbnail, view and the saved versions it does not already have; the bundle's home plan becomes home |
| plan not in this Doshy | added | added |
| file (piece, model, picture) | matched by **id**. Present: kept. Same id, other file: this Doshy's is kept. Not present: added (a file already stored under another id is shared, not stored twice) | same id: overwritten. Not present: added |
| mobile dashboard | matched by name like a plan; a taken name gets a number; its plan link follows the plan to its new id | the dashboard with that name is overwritten |
| preferences | only keys that are not set yet | every whitelisted key in the bundle |
| anything not in the bundle | untouched | **untouched**: nothing is ever deleted |

Piece ids (`my_...`) and model ids (`m_...`, `carmodel-...`) are written exactly as they are, which is what makes an imported plan find its pieces.

## Limits and safety

| | |
|---|---|
| bundle | 1.5 GB (`MAX_BUNDLE_BYTES`), exported and imported; the zip has no zip64, so a bigger one is refused with a plain message |
| entries | 20 000 files; names relative, no `..`, no `.` or empty segment, no absolute path, no drive letter, no backslash or control character, no two names that differ only in case, 255 characters at most |
| one file | a JSON document 256 MB (export refuses a plans.json over it, with a message); a stored resource 25 MB (the library's own limit); more than that is refused before it is read |
| unpacked | 3 GB in total; a deflated file that expands more than 200 times (and more than 1 MB) is refused; a deflated file is unpacked with a hard output cap |
| checks | every file read is checked against its CRC-32 and its size; every resource against its SHA-256 (the name it is stored under) |
| not understood | encrypted, split and zip64 zips, compression other than store and deflate |
| the library | 500 MB of files and 24 plans, as everywhere |

No file of the zip is ever written to disk under a name from the zip (names are keys into the bundle's known file list; unknown files are never read), nothing is executed, plan and setting text is cleaned like any other request. Home Assistant connections, guest links and secrets are ignored even when a hand made zip carries them (the preview lists them as ignored). Each export and import writes one line to the server log (`backup export`, `backup preview`, `backup import`); the `events` table is the owner's calendar, not an audit trail.

## The 3D card and a page with `?embed=1`

The 3D card of a Lovelace dashboard (`doshy-card`, an iframe of `/?embed=1&view=room:<name>`) is a read-only copy that keeps its plan and pieces in `sessionStorage` and sends nothing. The custom pieces store loads with the 3D scene, after the plan store has started its first reconcile with the server, and a frozen (embedded) sync used to skip every store that registered that late: **the card never read My pieces, so every imported model showed "MISSING: <name>, import it in My pieces", even in a Doshy that had all of them** (an import alone would not have fixed the card). `PlanSyncService.storage` now reconciles a late store when the page is embedded (it still never sends); `test/features/plans/application/plan-sync.service.embedded.test.ts` fails without the change. After an import, a card shows the models the next time it loads: reload the Home Assistant page.

## Measured

On a copy of a real library (one plan with 8 saved versions, 23 pieces, 29 models, one lighting picture, 2 mobile dashboards, 15 preferences; a 50 MB database), production build on Node 26, macOS, the server's resident memory sampled every 10 ms:

| | time | size | memory |
|---|---|---|---|
| `GET /api/backup/estimate` | a few ms | | the estimate was 0.04 % over the real zip |
| export, everything | 0.08 to 0.11 s | 48 776 191 bytes (`unzip -t` and Python `zipfile` both pass) | 165 MB idle, 267 MB peak, 249 MB and flat on a repeat; with a slow client (1 MiB every 50 ms) no growth at all |
| import, preview | 0.13 to 0.16 s | 48.8 MB upload | +91 to +107 MB |
| import, apply (empty database) | 0.28 s | 53 files, 1 plan, 2 mobile dashboards, 15 settings | +114 MB |
| a synthetic 403 MB bundle of 16 models: preview / apply | 0.73 s / 2.2 s | | +330 MB / +204 MB |

The memory of an **upload** is about 0.8 times its size, not a constant: with `src/proxy.ts` present Next buffers the request body in memory before the route sees it (the `proxyClientMaxBodySize` note in [database.md](database.md)), so the route's own streaming to a temp file cannot help there. A library at the 500 MB file limit therefore needs about 400 MB of headroom while it is uploaded. On a small device export without the 3D model files, or move them in a second bundle. Not measured: a 1 GB file, and uploads through the Home Assistant ingress front server.

## Moving your library to the add-on

1. On the dev server: **Tools > Manage > Backup and move > Export everything**. Keep every box ticked, **Download**. The file is `doshy-backup-<date>-<time>.zip` in your downloads folder.
2. Open Doshy in Home Assistant (the sidebar entry). **Tools > Manage > Backup and move > Import everything**, choose the file. Read the preview: how many plans, pieces and models are new, and the warnings.
3. Pick the mode. If the add-on already has a copy of your plan with the same name (you copied it by hand before), choose **Replace what is in the bundle**: that plan is overwritten and the old one stays as a version. If it is empty or you want to keep what is there, keep **Add what is missing**: a plan whose name exists arrives as "Name 2".
4. **Apply**, then **Reload**. My pieces lists the pieces and the 3D scene loads the models. Reload the Home Assistant page once more and the 3D cards show them too (see above).
5. Home Assistant connections and tokens are not in the zip: the add-on reaches Home Assistant through the Supervisor, and extra homes are set up again in **Settings** if you use them.

The download is a plain link and works through ingress with Home Assistant's own session; bundles over 750 MB were not tried through the add-on's front server.

## Code

`src/features/backup/`: `domain` (types and constants, the zip writer and reader, the validators, the merge planning, the whitelist, the ports and the server module), `data` (`backup.sqlite.repository.ts` reads and writes through the other features' repositories, `backup-apply.service.ts` the transaction, `backup-stage.service.ts` the temp file, the two use cases, the browser repository), `application` (the dialog store, the tool registry line), `presentation` (the dialog, lazy: `src/app/_shell/backup-host.tsx`). Routes: `src/app/api/backup/`. Tests: `test/features/backup/` (zip round trip also through `unzip -t` and Python's `zipfile`, limits, validators, merge, whitelist), `test/app/api/backup/` (the routes: success, 403, 415, 413, 429, scope, round trip into an empty database, both modes, rollback), `test/core/services/db/sql.utils.test.ts` (savepoints).
