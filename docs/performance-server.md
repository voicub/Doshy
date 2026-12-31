# Server performance: audit, harness and plan

Scope: the Next.js API routes, SQLite, the Home Assistant (HA) I/O, the background loops and the add-on entry. The browser side and the bundles are reported by the runtime and load audits next to this page; the earlier module-count work is in [performance.md](performance.md), how the server is built in [server.md](server.md) and [database.md](database.md).

## How it was measured

The machine was shared with three other audits and its load average was 60 to 280 for every run below (10 cores), so wall times and "slowest answer" numbers are inflated 3 to 10 times and jump between runs. What can be trusted: server CPU time per request (`process.cpuUsage`, still about 2x inflated by contention), bytes, request and call counts, memory, and the minimum of repeated micro-benchmarks. Every claim says which kind it is.

- Build: production `next build` and `next start` of commit `1fce2c0` in a git worktree under `/tmp` (BEFORE), and the same tree plus the changes below (AFTER). Node 26.8.1 (the Docker image runs Node 24).
- Database: a `VACUUM INTO` copy of the owner's database (33.8 MB: plan "Home" of 117 items and 20 KB, 60 saved versions, one 32.8 MB HDRI blob, 2 mobile dashboards). The real `data/housey.db` was only read, through `sqlite3 -readonly`.
- Home Assistant: `scripts/perf/fake-ha.mjs` (below), 1200 entities, 393 KB for `/api/states`, 5 ms latency. No real HA was contacted, no write route was called on a real server.
- Real browser: one private headless Chrome for Testing 150 tab on the production build, HA writes blocked in the tab, to learn what one open tab asks of the server.

Saved reports (small, from this machine under the load described above): `docs/perf-baselines/server-before-1fce2c0.json` (idle, every route with CPU, HA down and hang, BEFORE) and `docs/perf-baselines/server-after-backup-plan-idle.json` (idle, 1 to 4.8 MB plans, backup export and import, AFTER).

## The harness (dependency free, all in `scripts/perf/`)

| file | what it is |
|---|---|
| `fake-ha.mjs` (+ `fake-ha-fixtures.mjs`, `fake-ha-ws.mjs`) | Fake Home Assistant: REST and a hand written WebSocket server for every call the Doshy server makes (states, history, logbook over WS, statistics, registries, calendars, camera, template, services that change states, conversation). Deterministic from `--seed`. Controls: `GET /__stats` (calls per path, WS commands, refused connections, max concurrent), `POST /__reset`, `POST /__mode` with `{ down, hang, latencyMs, jitterMs, errorRate, drift }` (`drift` makes about 5 percent of the sensors change on every read, so the states ETag changes like a busy home). Also importable: `startFakeHa(options)`. |
| `fake-ha-faults.mjs` (used by `fake-ha.mjs`) | Fault injection and push for the fake: `--latency <ms>`, `--fail-rate <0..1>`, `--ws-stall <ms>` (also `POST /__mode { wsStallMs }`: every WebSocket command except `ping` is held that long, a huge value never answers), `--churn <n>` (`churnPerSecond`: n random sensors change every second, a live home), `subscribe_events` (`state_changed`) and `subscribe_entities` pushes for every change, `POST /__restart { downMs }` (every socket destroyed, the port closed for `downMs`, stats kept). `GET /__stats` adds `ws` (opened, closed, open, authenticated, subscribers, events pushed) and `restarts`. Tested by `scripts/perf-fake-ha.test.mjs`. |
| `ha-browser-audit.mjs` | REAL headless Chrome audit of what each page kind asks of the server (main, room, 3d and rack embeds, rack panel, wall display, mobile dashboard, mobile kiosk): every request through the DevTools protocol per route per minute, the load burst of the first 15 s with sizes, the same window on the fake Home Assistant (REST per path, WebSocket connections and commands), server CPU, RSS and log lines, then the tab hidden and shown again. `--proof` checks an embedded card: no `/api/ha/notifications`, nothing between the page's own hidden and visible events, the first states request within 500 ms of the visible event, and (`ha-browser-scroll-proof.mjs`) none while the card is scrolled out of a cross-origin parent page and one when scrolled back. `ha-browser-shots.mjs` saves PNGs of the room and 3d embeds and the main page once the scene has settled. |
| `ha-traffic-bench.mjs` (+ `ha-patterns.mjs`, `ha-traffic-pages.mjs`, `ha-bench-lib.mjs`) | VIRTUAL pages (polling loops copied from the audit, not browsers) against the real built server and the counting fake: scenarios `pages` (1, 4, 8 pages), `latency`, `stall` (WebSocket commands never answered), `restart` (HA down 40 s) and `soak`. `ha-patterns.mjs` holds the measured patterns (`before`; `derive` makes one from an audit JSON for an `after` run). |
| `server-probe.cjs` | Preloaded into the server with `--require` (`DOSHY_PROBE_OUT=/tmp/p.json`). Changes nothing, writes `p.json.<pid>` every 5 s: per route count, status, bytes, latency and CPU percentiles; per 5 s window event loop delay, CPU, RSS (with a 200 ms peak) and heap. Calls may carry `x-bench-label` to be told apart. |
| `server-bench.mjs` (+ `bench-stats.mjs`, `bench-profile.mjs`, `bench-scenarios.mjs`) | The runner. Starts the fake HA in process and `next start` in a built folder with the probe, on a COPY of a database (it refuses a path that looks like `data/housey.db`). Scenarios: `idle` (the daily backup falls in it), `routes` (every route cold and warm, with server CPU), `load` (N virtual browsers, six connections each, boot burst then the steady polls, 20 percent also edit, toggle and open history), `history` (month-long reads with a ping to see stalls), `plan` (1, 3 and 4.8 MB plans), `upload`, `backup` (export and import), `hadown` (HA refuses, then hangs). |
| `cpu-profile-summary.mjs` | Summarises `.cpuprofile` files: self time per function and per category (zlib, JSON, SQLite, GC, Next, app). |

```
sqlite3 -readonly data/housey.db "VACUUM INTO '/tmp/copy.db'"
next build        # in a worktree: git worktree add /tmp/wt HEAD && cd /tmp/wt && npm ci && npx next build
node scripts/perf/server-bench.mjs --app /tmp/wt --db /tmp/copy.db --scenarios idle,routes,load,history,plan,upload,backup,hadown \
  --browsers 20 --seconds 60 --drift --cpu-prof /tmp/prof --out /tmp/report.json
node scripts/perf/cpu-profile-summary.mjs /tmp/prof
node scripts/perf/fake-ha.mjs --port 3290 --entities 1200 --latency-ms 20      # stand alone; HA_URL=http://127.0.0.1:3290 HA_TOKEN=fake-token
```

Home Assistant traffic (counts per minute from the fake's `/__stats`, a copy of the owner database, a fake HA; the Doshy server is the standalone `server.js` the add-on runs):

```
node scripts/perf/ha-browser-audit.mjs --app /tmp/wt --db /tmp/copy.db --label before --out /tmp/before-browser.json [--proof]
node scripts/perf/ha-patterns.mjs derive /tmp/after-browser.json > /tmp/after-patterns.json
node scripts/perf/ha-traffic-bench.mjs --app /tmp/wt --db /tmp/copy.db --scenario pages|latency|stall|restart|soak --patterns before|/tmp/after-patterns.json --out /tmp/r.json
```

For a soak test run `node scripts/perf/server-bench.mjs --app /tmp/wt --db /tmp/copy.db --scenarios load --browsers 8 --seconds 1800 --drift --out /tmp/soak.json`: N virtual tabs poll `/api/ha/states` (and the other steady polls) against the fake HA while `server-probe.cjs` (preloaded into the server, nothing is added to the app and no route exposes process internals) samples the server's RSS, `heapUsed` and external memory every 5 s. Read `load.server.rssMB.trendPerHour`, `heapMB.trendPerHour` and `externalMB.trendPerHour` (the least squares slope after the first fifth, MB per hour: a leak is a steady positive number, a warm-up or a garbage collection saw is not) and `memoryEveryMinute` (`[seconds, rss, heapUsed, external]` per minute, in the `--out` report). Compare BEFORE and AFTER on the same fixture back to back; on a quiet machine the latency columns become meaningful too.

## Traffic of one tab (real Chrome, production build, 120 s)

- **Page load**: 23 identical `GET /api/db/settings` (two bursts in the first 2 s: each lazily registered store reconciles on its own; fixed by PerfLoad with a single flight in `plan-sync-reconcile.service.ts`), then dashboards, the plan, pieces (`resources?kind=piece&inline=1`), advisor settings, calendars (list and events), areas, registry (263 KB), notifications, the dashboard's own events and the states.
- **Idle, per tab**: about 26 requests a minute: `/api/ha/states` every 3 s (95 percent are 304), `/api/db/dashboards` every 15 s (304), `/api/ha/notifications` every 30 s (one HA WebSocket each). Nothing else polls while panels are closed.
- **Cost to HA**: one tab made 43 REST `states` reads and 5 WebSocket commands in 120 s. 20 tabs with drifting states made 56 REST and 9 WebSocket calls a minute in total (3.25 per tab per minute, at most 8 connections at once): the 1 s states cache, the single flights and the TTL caches do their job, N browsers cost HA about one read a second.

## Findings, ranked

1. **`VACUUM INTO` stalled the whole server** (fixed). Micro-benchmark, 7 runs, min / median of the time the event loop is held: 32 MB database 129 / 217 ms, 233 MB database 638 / 2016 ms (grows with the data, a 756 MB legal database would hold it for seconds). Every export (Data panel) and the daily backup paid it. Online backup (`node:sqlite` `backup()`, 100 pages per step): longest loop gap 6 / 17 ms and 11 / 50 ms for the same files. End to end in the bench (load average 240, so only the direction counts): slowest answer of a cheap route during the daily backup 855 ms before, 171 ms after; ping p99 during an export 628 ms before, 186 ms after. Cost: the copy is a page for page image (not compacted) and writes with `synchronous = FULL`, so on a saturated disk it takes longer (export 2.0 s before, 7.7 s after in that run) while the server stays responsive.
2. **File tracing pulled the whole project into the server output** (fixed). `dbFile()` resolves a path from an environment variable, and Turbopack warned "Dynamic filesystem access causes tracing of the whole project": every route's `.nft.json` listed 5349 files and the build as a whole 5859 unique files (`src`, `test`, `docs`, `scripts`, `custom_components` ... 32 MB without the 167 MB npm cache that happened to sit in my worktree). With `output: "standalone"` (the Docker image and the add-on) all of them are copied into the image. After the `turbopackIgnore` marker: 111 files per route, 1035 unique files, 13.8 MB, the warning is gone.
3. **Large HA history answers are the biggest event loop and memory cost.** A month of 40 sensors (33 MB of HA JSON) costs 0.9 to 1.3 s of server CPU on the first read (`series`, `history/replay`), most of it `res.json()`; standalone, parsing the same 33 MB costs 306 to 358 ms of CPU and +52 to 76 MB RSS; in the server the RSS went from 127 to 434 MB after the five heavy reads of the `history` scenario (heap 162 MB) and does not come back. Warm (cached 30 s to 2 min) the same reply costs 35 to 55 ms of CPU (stringify and gzip of 0.9 to 1.2 MB each time). Reading through `readCapped` instead of `res.json()` was measured and gives the same peak, so it was not changed. A real recorder keeps 10 days by default, which bounds the payload, but a fast sensor (one value every 10 s) for 40 entities is about 100 MB. See the plan.
4. **Per request floor of about 3 ms of CPU** (a 304 of `/api/ha/states` 2.8, small JSON routes 4 to 7, at load 137): Next's routing and `src/proxy.ts`, which every request passes (the guest-only gate needs `/api`). Not reducible without dropping features; at 26 requests a minute per tab it is irrelevant.
5. **Big plans**: `PUT` parses the body, validates, stringifies again and writes the row: per save 15 / 29 / 69 ms of CPU for 1 / 3 / 4.8 MB plans, a full read 11 / 25 / 37 ms, the `since=rev` poll 4 to 7 ms, the plan list 4 to 6 ms (CPU p50, before). The owner's 20 KB plan is 1 to 2 orders of magnitude below that. SQLite stores `json` before `version`, `format`, `bytes` and `summary` in the `plans` row, so reading those walks the overflow chain: dashboards list 6 us (20 KB), 20 us (1 MB), 1.6 ms (3 MB), 2.7 ms (5 MB). A covering partial index was tried and the planner prefers the unique `plans_one_working`, so it would need `INDEXED BY`; at 15 s polls per tab 3 MB costs 0.01 percent CPU, so no migration was added.
6. **HA down and hanging** (5 tabs, 45 s): when HA refuses, `/api/ha/states` answers 502 in 25 ms (p50) and `/api/db/*` is not affected at all (304 in 9 ms); polls recover on the next one. When HA hangs, each states poll waits for the 10 s timeout (p50 8 s, then 502) because every poll shares the one stuck fetch, so recovery after HA is back can take up to 10 s; `/api/db/*` stays at 22 ms p50. No retry storm: attempts are one per poll when refused (tabs x 20 a minute), one per 10 s when hanging.
7. **Everything else was already good**: all hot queries use an index (`EXPLAIN QUERY PLAN`; the only full scans are of `settings`, `blobs`, `resources`, `guest_links`, `mobile_dashboards`, `ha_connections` and the purge selects, each bounded by a cap and 6 to 240 us); server caches are all bounded (`ttlCache` with a key cap, maps with a limit, disk caches with a byte cap); states shaping is 1.5 ms parse + 0.5 ms stringify + 0.1 ms sha1 + 2.2 ms gzip (160 KB shaped, 17 KB on the wire) per fetch, once a second at most; uploads stream (20 MB upload stored in 322 ms, revalidation 304 in 3 ms from the stored hash, RSS +75 MB at the peak); first request to a route costs at most 54 ms of extra CPU; `next start` is ready in 217 to 379 ms and the first answer in 84 ms on a free machine; the ingress front server streams and rewrites only HTML and the manifest; no `setInterval` leaks were found by reading (the loops are `unref`'d and kept on `globalThis`).

## What was fixed

| change | files | before | after |
|---|---|---|---|
| Daily backup and the export use SQLite's online backup in steps (`snapshotToAsync`; `dailyBackup` and `exportBackup` are async; the tick is guarded against overlap; falls back to `VACUUM INTO` on Node older than 22.16). The migration copy and the import safety copy stay synchronous on purpose (the schema must not change before the copy exists). | `src/core/services/db/backup.utils.ts`, `connection.utils.ts`, `database-admin.usecase.ts` (+ interface), `src/app/api/db/backup/route.ts`, `test/core/services/db/backup.utils.test.ts` | loop held 129 to 217 ms (32 MB), 638 to 2016 ms (233 MB) | longest gap 6 to 17 ms, 11 to 50 ms |
| `turbopackIgnore` marker on the one dynamic path | `src/core/services/db/connection.utils.ts` | 5859 traced files, 5349 per route, build warning | 1035, 111 per route, no warning |

Tests: the daily backup test (once a day, newest 7 kept), a complete and openable async copy, the event loop turning at least 10 times during a 24 MB copy, and a write made between two steps being in the copy. A real copy now waits for the disk to confirm it (fsync), so under heavy disk load each takes seconds: the tests make as few real copies as they can.

## Memory of the long running process (src/core/services, src/app/api, the features' `data/`)

The server lives for weeks in the add-on. Every module level or singleton holder is bounded by a count, a TTL sweep or the number of homes (at most `MAX_HOMES` + 1), and the ones that hold big answers also let go when nobody asks any more. The sweeps are `unref`'d `setTimeout`s that exist only while something is stored (`src/core/utils/sweep-timer.utils.ts`).

| Holder | Bound | Release when idle |
|---|---|---|
| `ttlCache` (`src/core/utils/ttl-cache.utils.ts`: calendar, history, series, replay, routines, anomaly, advisor, polyhaven lists, guest plan snapshots, ...) | `maxEntries` per cache, oldest first | an answer older than its ttl is dropped by the sweep |
| `guardedCache` (states, areas, notifications, registry) | `maxEntries` | a key nobody asked about for `staleMaxMs` is dropped |
| shaped states copy (`ha-states.gateway.ts`) and parsed guest states (`guest-states.gateway.ts`), `expiringMap` | one per home, least recently used out | 5 minutes after the last read; the shaped copy holds the mirror's list only through a `WeakRef` |
| the state mirror and the WebSocket sessions (`ha-state-mirror.utils.ts`, `ha-ws-pool.utils.ts`) | one per home plus one spare | the mirror drops its list and unsubscribes after 5 minutes unused, a session closes when idle |
| prepared statements (`sql.utils.ts`) | 256 per connection | the texts are fixed in the code |
| PMTiles leaf directories (`pmtiles.utils.ts`) | 32 per archive, 3 archives | with the archive |
| fetch functions per home, home status notes (`ha-server.utils.ts`, `ha-connections.utils.ts`), address verdicts (`ha-url.utils.ts`), test databases (`connection.utils.ts`) | homes + 1, 64, 4 | none needed (a few bytes each) |
| guest rate limits and PIN lockouts (`guest-limits.utils.ts`) | `maxKeys`, expired first | bounded |
| decoded terrain tiles (`site-terrain.usecase.ts`), the NASA list (`nasa.source.ts`), the Overture release | 16 tiles (about 4 MB), one list, one release | by their own ttl on the next use |

Logging: `LoggerService.warn` and `.error` and `serverProblem` (`src/core/services/logger/`) write an identical message once, count the repeats and write one summary per 10 minutes (`repeat-gate.utils.ts`, at most 64 keys). Home Assistant outages go through `ha-log-throttle.utils.ts` the same way. `next dev` copies every server `console.*` call and every console message the browser forwards into `.next/dev/logs/next-development.log`, which it empties only at start and never caps (it reached 11 GB after an HMR error loop): nothing in our code writes per request any more, but a failing build that Next itself reports on every hot reload still grows that file. `experimental: { mcpServer: false }` in `next.config.ts` turns the file off (Next's MCP `get_logs` tool reads it); delete the file when it is big.

## Recommended, not done

| item | why | effort |
|---|---|---|
| Cap and chunk HA history reads (ask HA in slices of a few days, parse and shape each, yield between them, cap the bytes per answer) | finding 3: removes the 0.3 to 1.3 s stall and the 300 MB high water mark on a Pi; changes the gateways of `live`, `replay`, `time-machine` | medium, needs a fake HA with realistic 10 s sensors (the fake supports it) |
| Cache the serialised reply and an ETag of the big cached answers (series, replay, registry, areas) | 35 to 55 ms of CPU per warm hit; rare (30 s cache), so low value | small |
| One persistent HA WebSocket (or `subscribe_entities`) instead of a socket per command and a full `states` read a second | HA does 1 serialisation of 1200 states a second as long as a tab is open; WebSocket deltas cost it nothing. Our side is only 4 ms of CPU a second | large, reconnect and per-home lifecycle |
| 5 s timeout for `states` (10 s default) and remember a refusal for 1 to 2 s | recovery after a hang in 5 s instead of 10; fewer attempts when HA is down and many tabs poll | small |
| Delta states (`?since=etag`) | only matters behind the add-on's ingress (the Supervisor proxies every 250 KB poll in Python); a busy home changes the body every second | large, client and server contract |
| Skip the second `JSON.stringify` of a plan on save (validate the text, slice the counts) | 15 to 69 ms of CPU per save of a 1 to 5 MB plan, none for the owner's 20 KB | medium |
| Run `docker`/`next` with `--max-old-space-size` on a 1 GB Pi | the high water mark in finding 3 | trivial, needs a real Pi to choose the value |

## Not verified

A real Pi or phone, a real HA with its recorder (history sizes are the fake's), the Supervisor ingress path under load, a 30 minute soak (the harness above runs it; the numbers belong in the release notes of the run that did it), and absolute latencies (see "How it was measured").
