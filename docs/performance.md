# Performance

Measured with `next dev` and `next build` / `next start` (Next 16.4.6, Turbopack) on one Mac that was heavily shared (load average 40 to 300), so wall times are noisy and server CPU seconds, module counts and bytes are the numbers to trust. Three trees: BEFORE (`f124482`, the last commit before the clean architecture migration), AFTER-refactor (`81d71bd`) and AFTER-fix (this branch). Throwaway database (`HOUSEY_DB_PATH`), `HOUSEY_AUTOMATION=off`, real Home Assistant read only.

## What was wrong

`container.ts` and `container.server.ts` loaded every feature module with a static import, and 170 files (every thin route, every store and hook) import the container. So any API route compiled and loaded the whole application, and the browser entry carried every use case. Fixed by the lazy container (`docs/architecture.md`, "Performance rules").

## Numbers (medians of 3 cold dev starts unless noted)

| Measure | BEFORE | AFTER-refactor | AFTER-fix |
|---|---|---|---|
| modules reachable from one API route (esbuild graph) | 24 (165 KB) | 616 (3.2 MB) | 74 to 118 (211 to 458 KB) |
| first call `/api/db/dashboards` (dev compile), wall | 1.1 s | 9.6 s | 0.9 s (1 run) |
| first call `/api/db/dashboards`, server CPU | 1.3 s | 18.8 s | 1.9 s (1 run) |
| first call `/api/ha/states`, `/api/db/mobile`, `/api/site/data`, `/api/index`, wall | 0.8, 0.4, 0.5, 0.35 s | 2.5, 1.9, 1.7, 1.6 s | 1.2, 0.5, 0.5, 0.3 s (1 run) |
| first call `/` (dev compile), server CPU | 42 to 45 s | 48 to 71 s | 45 s (1 run) |
| server CPU for the whole cold sequence | 55 s | 103 s | 50 s (1 run) |
| Dashboard static first-load closure (esbuild graph) | 760 modules, 3.4 MB | 1065, 3.9 MB | 1026, 3.8 MB |
| dev JS requests at boot, decoded size | 51, 22.2 MB | 69, 24.9 MB | 69, 24.5 MB |
| boot main thread script time, 15 s after load (paired run, same Chrome) | 5.5 to 6.3 s | n/a | 5.6 to 5.95 s |
| time until the house shows (paired) | 5.7 to 7.0 s | n/a | 5.9 to 7.0 s |
| React commits in 30 s idle (paired) | 209, 220 | n/a | 194, 230 |
| API requests in 45 s idle | same set and counts | same | same |
| production `.next/server` JS | 4.4 MB (38.6 MB dir) | 13.6 MB (100 MB dir) | not rebuilt |
| production static JS | 7.88 MB, 231 chunks | 8.03 MB, 223 chunks | not rebuilt |
| `next start`, first `/api/index`, RSS after the sequence | 254 ms, 169 MB | 1332 ms, 239 MB | not rebuilt |

Frame rate and scene size (527 meshes, 440 geometries) did not change between BEFORE and AFTER-refactor: the 3D scene was never the regression. The earlier ItemInner render difference seen between runs was Home Assistant data, not code (paired runs gave identical counts).

## Still slower than BEFORE

- The client entry has about 270 more modules in dev (more, smaller files after the split, and a few more modules pulled by the stores' module imports). Production static JS is within 2 percent.
- `tsc` and the production type check ran about 60 percent longer on the bigger program.

## Guards

`node scripts/arch/check-di.mjs` (DI imports), the `arch/no-di-in-render` lint rule, and the module count per route: `npx esbuild --bundle --metafile ...` on a route should stay in the low hundreds.

Bundle budget and first load: `npm run check:bundle`, numbers and method in [performance-load.md](performance-load.md).
