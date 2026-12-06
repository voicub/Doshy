# UX redesign progress

Before and after numbers per phase of [ux-redesign-plan.md](ux-redesign-plan.md), one table each: metric, before, after, how it was measured. The probes are in the appendix of [ux-audit.md](ux-audit.md). The lead keeps this file; each phase agent adds its own section.

## Phase 0: Foundations

| Metric | Before | After | How measured |
|---|---|---|---|
| Design tokens (type, space, hit, radius, elevation, motion, icon, scene text) | 0 | 37, defined on all 6 themes | computed style of `<html>` for each `data-theme` in the gallery (`docs/ux-prototypes/primitives.html`), 0 missing on neon, blueprint, daylight, amber, graphite, contrast; plus `test/app/theme-tokens.test.ts` |
| `--scene-text-bg` contrast pair in the theme test | none | 18 tests (+ 3 on the token file): 6 themes x 3 status palettes, `--text`, `--text-2`, `--text-3` at 4.5:1 (7:1 High contrast) over a white and a black scene | `npx vitest run test/app/theme-tokens.test.ts`: 46 pass (25 before). Alpha .85, not the planned .78 (dim text failed at .78 over white on dark themes). Status-coloured text is not covered by the backing (needs `--panel-solid`) |
| CSS ratchet baseline (numeric `font-size` / `font:` shorthand with px / distinct radius values / radius declarations / numeric z-index / hex literals) | not counted | 373 / 719 / 22 / 167 / 96 / 79, committed, in `npm test` | `node scripts/arch/check-css.mjs`; the first three match the audit (373, 22, 96); hex is 79 against the audit's 81 (declaration values only, theme files and the token file excluded) |
| Shared primitives | Notice, Skeleton, Empty and Error state did not exist (one-off copies per feature) | Notice, Banner, Skeleton, EmptyState, ErrorState in `src/core/components/ui` with roles, names and states | `test/core/components/ui/notice.test.ts` (12 tests) and the gallery looked at in neon, daylight, high contrast, amber with Eco, and with the 44px touch switch |
| Icon-only controls without an accessible name | the audit probe saw 0 on desktop Live | 0 of 181 icon-only controls in all of `src` (45 dock buttons, 92 standard actions, 44 to review for a visible label) | `node scripts/arch/icon-audit.mjs`, a static scan of every .tsx; list in `docs/ux-icon-audit.md` |
| Visual change to existing screens | n/a | none: the production build adds 7 CSS rules, all custom-property declarations, and removes 0 | rule-by-rule diff of the compiled CSS of a build of HEAD against a build with phase 0 (5,476 to 5,483 rules) |
| Bundle budget | n/a | green (`cssBytes` 564,262 of 583,270; first load JS gzip 741,655 of 764,514) | `node scripts/arch/check-bundle.mjs` on a production build with phase 0 only (the new primitives are not imported by the app yet) |

## Phase 1: Fixes

All numbers: a production build of HEAD `b76dab7` (before) and of the working tree (after), each in a git worktree under /tmp with a copy of the owner's database, headless Chrome 150 (software GL, so the 3D view shows its "lost its graphics connection" card in these runs), a fake Home Assistant injected into the page (47 entities, the office window contact open), writes blocked. Touch layouts use a Chrome with a coarse primary pointer.

| Metric | Before | After | How measured |
|---|---|---|---|
| Dock panels closed by Esc (focus on the dock button that opened it), 1366x768 | 2 of 20 (Entities, Statistics) | 20 of 20: Entities, Climate, TV, Statistics, Scenes, Routines, Home health, Twin health, Advisor, Media, Energy, History, Sunlight, Night sky, Map, Plans, Mobile dashboards, Maintenance, Data, Graphics | click the button, wait for the lazy panel, press Escape, count dock buttons that are active; the Map closed in the audit but not in this run's first probe |
| Right edge panels open at once (Statistics, then Energy) on `regular` | both stayed open | Energy replaces Statistics; Climate (left) and Energy (right) coexist | click Statistics, Energy, Climate at 1366x768 |
| Alert at 800x480 (banner plus duplicate toast) | banner 54 + toast 58 + gap, about 120 px | banner 54 px, one row, no toast | `.alert-banner` and `.inbox-toast` boxes; `AlertDriver` no longer writes the inbox toast |
| Alert at 390x844 | banner 95 + toast 76 | banner 95 (buttons wrap under the text), no toast | same probe |
| Phone strip fits 390 px | Menu button at x 397 to 441, bell ends at 393 | last item (bell) ends at 382; no Menu button (More in the bottom bar is the door) | bounding boxes of `.cstrip` children |
| Tab stops before the mode bar, 800x480 | 82 stops, 25 of them off screen | 25 stops, 1 off screen (a room rail row in its own scroll column); the room sheet rows now come after the bar in DOM order; two skip links are the first stops | tab-order probe of the audit appendix, off screen = bounding box outside the viewport |
| Landmarks and dialogs | 0 `main`, no `dialog` role on panels | 1 `main` (the scene), every closable `HudPanel` is a `dialog` named by its title, skip links to the scene and the mode bar | DOM query |
| Raw runtime text ("fetch failed", "HA_URL / HA_TOKEN not set") | shown as the message in the offline banner, Events, History charts, Statistics, thermal panels, Home health, Advisor, routines scan, room areas | one sentence from `plainError` ("Doshy cannot reach Home Assistant."); the raw text stays under Details in the Events panel | `test/core/utils/plain-error.utils.test.ts` and the offline banner on screen |
| Events panel Retry | none | Retry button (ErrorState) | `useEventFeed().retry` |
| Palette empty query | 191 rows, 12 "Focus ..." first | Recent (last 5 run), Suggested (Scenes, Graphics, Climate, Energy, Statistics), 4 rooms; typing searches all rows; no-match line says what to try | `test/features/commands/domain/command-start.utils.test.ts` (not looked at in the browser) |
| Text on the picture (room rail, rail title, brand wordmark and status line) | no backing, `--muted` text 10 to 10.5 px | `--scene-text-bg` backing, `--text-3`/`--scene-text`, 11 px | looked at in neon at 1366x768; contrast pair proven by `test/app/theme-tokens.test.ts` (Daylight and the other themes were not looked at) |
| Unit tests | 0 for the stack | `one-panel.utils.test.ts` 23, `plain-error` 15, `command-start` 3 | `npx vitest run` |

## Phase 2: Mode bar and Tools

Method: a production build of HEAD `d8fe64c` (before) and of the working tree (after), each in a git worktree under /tmp with a copy of the owner's database, a fake Home Assistant (`scripts/perf/fake-ha.mjs`, 150 entities, no TV linked, so the old Live dock shows 26 buttons, 27 with a TV), headless Chrome 150 with software GL at Eco, writes never sent. Touch layouts use a coarse pointer emulated for the run (`Emulation.setEmulatedMedia` pointer coarse). Counts are visible `button`s inside the bar (`.dock` before, `.mode-bar` after).

| Metric | Before | After | How measured |
|---|---|---|---|
| Desktop Live bar controls, 1366x768 | 26 (27 with a TV) | **10**: 4 modes, Scenes, Climate, Energy, Statistics, Tools, Cmd K | button count of the bar; target at most 13 |
| Desktop Plan bar controls | 37 | **8**: 4 modes, Undo, Redo, Tools, Cmd K | same; target at most 14 |
| Desktop Furniture / Link bar controls | 21 / 16 | 8 / 6 | same |
| Interactive controls in the default Live view, 1366x768 | 109 | 92 | the audit probe (appendix of `ux-audit.md`) |
| Phone Tools sheet height, 390x844, Live | 2,841 px (the More sheet: body 2,789 plus header 52) | **968 px** (body 916 plus header 52), 29 tiles in 6 groups | `scrollHeight` of `.csheet-body` plus header; target at most 1,100 |
| Touch targets under 44 px in the bar and the sheet (coarse) | 2 on the phone (probe) | 0 | `offsetWidth`/`offsetHeight` of every button and the search box in the bar and the sheet |
| Bar on 800x480 | 4 modes and More | 4 modes, Scenes, Climate, Energy, Tools, 100 px each, no clipped label | bounding boxes |
| Bar on 390x844 | 4 modes and More (equal columns) | 4 modes and Tools, 78 px each, "Furniture" not clipped | bounding boxes |
| Every old dock and compact menu control reachable in at most 2 taps | n/a | 0 lost: every control of the old dock and menu is listed in `test/app/_shell/old-dock.fixture.ts` (built from the code before the change) and walked against the registry | `test/app/_shell/tools.registry.test.ts` (13 tests) |
| Display and Appearance on the desktop (audit N5) | no visible control | Tools, Manage, Display; also found by searching "theme" or "appearance" | looked at; `tools.registry.test.ts` |
| Kiosk | Entities, Shortcuts and the palette row hidden | the same three tiles hidden (29 tiles became 25 with `?kiosk=1`) | DOM count |
| Esc, scrim tap, close button | Esc closed the compact menu only | Esc closes the Tools popover and sheet through the panel stack; a tap outside and the close button too | looked at and driven in the browser |
| Bundle budget | first load JS gzip 741,655 (phase 0) | 742,849 of 764,514; CSS 570,579 of 583,270 | `node scripts/arch/check-bundle.mjs` on the build; the sheet itself is lazy |
| Runtime, panels scenario (10 open and close rounds, 800x500, tier low) | DOM nodes 998 to 1,007, listeners 6,290 to 6,281, R3F commits 38 to 39 | DOM nodes 989 to 1,005, listeners 6,031 to 5,998, R3F commits 37 (dev build, component attribution; same run before: 27) | `scripts/perf/runtime-bench.mjs --scenarios panels`; see the note below |

Found and fixed while measuring: the first version wrapped the whole dashboard in the tool context provider, and the R3F canvas bridges every context above it, so each dashboard render re-committed the 3D scene (R3F commits 66 to 70 against 38 to 39, `CanvasImpl` and `Provider` in the trigger list). The provider now wraps the HUD only; the commits are back to the old level. Lesson recorded in `docs/tools.md`: never put a context whose value changes above the canvas.

`scripts/perf/runtime-scenarios.mjs` opened rows through the old menu (`.cs-menu`, `.more-row`, already stale since phase 1); it now opens the Tools sheet (`.ts-tile`) and, for layers, the Scene and sky view.

Where every old control went (reach: bar = one tap, Tools = two taps, strip = the edit strip of the compact layouts, one tap):

| Old control | Now |
|---|---|
| Live, Plan, Furniture, Link | the bar, labelled, on every layout |
| Entities, Climate, TV, Statistics, Scenes, Media, Energy | Tools Home or Control; Scenes, Climate, Energy, Statistics are default pins |
| Routines, Advisor | Tools Control |
| Home health, Twin health, Maintenance, History, Events, Who is where | Tools Insight |
| Sunlight, Night sky, Map, Walk, Scene and sky (compact layouts) | Tools Explore |
| Plans, Mobile dashboards, Data and backups, Share, Graphics, Display, Shortcuts, Search and commands | Tools Manage |
| Calendar, Notifications | Tools Home |
| Plan drawing tools (15), Building, Surroundings, Trace, Sync, Templates, Export, Import, Reset | regular layout: Tools Edit group; compact layouts: the edit strip (unchanged) |
| Furniture: Select, Catalog, Paint, Duplicate, Rotate, Lock, Delete, Pick through | regular layout: Tools Edit group; compact layouts: the edit strip and quick toolbar |
| Link: Map areas, Connect energy, Sync | Tools Edit group (regular); the edit strip (compact) |
| Undo, Redo | the bar (regular layout, Plan and Furniture); the edit strip (compact) |
| Cmd K palette button | the bar (regular layout); the "Search and commands" tile (every layout) |

Deviations and decisions for the lead:

- The edit strip stays on the compact layouts and is not added on the regular one: the regular layout lists the editing tools in the Tools sheet (2 taps, as the plan's acceptance allows) and keeps the hotkeys; the tool rail is phase 5.
- A pinned tool shows only in the "Pinned" row of the sheet, not again in its group (it saves a row on the phone). Pins are saved in this browser only (`doshy-tool-pins`, null until changed).
- Events got its own icon (list), Routines (repeat), Twin health (stethoscope) and Night sky (moon) too: the plan's rule "one icon, one meaning" had the dock reusing two icons.
- The Scene and sky controls the old phone menu had in its Scene section are the second view of the Tools sheet on compact layouts (phase 6 moves them to the Scene popover). The desktop top bar keeps its own copies until then.
- Not verified: real touch hardware, a real Pi, the 1024x600 viewport, the amber, graphite and blueprint themes (neon, daylight and high contrast were looked at), screen reader output, and the file picker of "Import plan" on the regular layout (the old one lived in the dock).

## Phase 3: Layers and time

Method: the working tree in a git worktree under /tmp (dev server, a `VACUUM INTO` copy of the owner database, `scripts/perf/fake-ha.mjs` with 150 entities, writes never sent), headless Chrome 150 with software GL at Eco and Light. Touch layouts: a second Chrome started with `--blink-settings=primaryPointerType=2,...` and raw CDP metrics override plus touch emulation (the browser tool's own emulation turned `pointer: coarse` off), so `--hit` was 44 px there. "Before" is the phase 2 build (HEAD `526ad36`) read from the screenshot at the top of this work and from the code.

| Metric | Before | After | How measured |
|---|---|---|---|
| Places that change what the house is painted with (Live, regular layout) | 6 pieces over 3 rows at the bottom centre: Layers button, History button, Events button, Layer segmented (6 options), Show segmented (6 options), heat legend card | **1 pill** (Layers) bottom left; one colour key chip beside it only while a layer is on | `.hud-bottom` children in the browser: only the mini player is left; `.livelayers`, `.heatpick`, `.lp-bar`, `.tm-chip`, `.layer-slot`, `.livestack`: 0 of each |
| Taps to a layer (every one of the 19: 5 heat maps, 5 live layers, 9 registered layers) | 2 to 3 (Layers, row; or Layer segmented, one tap; Show segmented, one tap; on a phone Tools, Scene and sky, row = 3) | **2 on every layout** (pill, row); the six overlay rows of the bench scenario were reached the same way | `scripts/perf/runtime-scenarios.mjs` layers scenario now clicks the pill and the row (no click error for all six) |
| Doors to History / Events | Time chip button, the Tools tile, the Scene and sky row (3 each), plus Y and the palette | the pill's Time and Events tabs; Y and the palette rows stay; no tile (`tile: false`) | `test/app/_shell/layers-doors.test.ts` |
| Layer off cost, 800x500, tier low (the bench `layers` scenario, `None` row) | n/a | DOM nodes 573 with the sheet closed against 652 to 659 at baseline, listeners 1,685 against 1,689 (no leak), React commits 5 to 8 in 1.5 s, draw calls per frame 726 to 1,179 (software GL, varies with the camera), R3F commits 2 | `node scripts/perf/runtime-bench.mjs --scenarios layers --tier low` (dev build, one run). The sheet is a lazy chunk and mounted only while open; the pill subscribes to three values |
| One layer at a time | any mix (a heat map over a live layer over three overlays) | exactly one, in all three stores; strengths kept; the L key and the palette rows go through the same function | `use-layer-choice.test.ts` (6), `overlay-layers.store.test.ts` (+2) |
| Touch targets under `--hit` in the sheet and the pill (coarse, 390x844) | n/a | 0: pill 44 px, rows, tabs and Options summaries `var(--hit)` | `getBoundingClientRect` of the pill (114x44) and the CSS (`min-height: var(--hit)`); not every row was measured |
| Unit tests | none for the UI | layer list 4, layer choice 6, legend maths 5, sheet state 3, tabs 2, doors 4, replay `show(hours)` 3, store `select` 2, palette commands 2 | `npx vitest run` on those files |

Looked at: 1366x768 pill, key chip, sheet on each tab and on Heat leaks with its key; 390x844 pill and chip, peek sheet; 800x480 side sheet. Not looked at: other themes than Neon (the CSS uses theme tokens only), High contrast, Daylight, 1024x600, 1920x1080, the sheet with Options open on every layer, Wi-Fi and Circuits Options on a plan that has them.

Decisions and deviations for the lead:

- **One layer at a time is a loss of the old stacking** (circuits with water, or presence with a heat map). The plan asks for it; the stores still hold lists and `toggle` still stacks, only the UI and `chooseLayer` go one at a time. Say if stacking of hidden layers should come back as checkboxes in an Energy and utilities group.
- The live layers `heat` and `humidity` (room glow with numbers) are rows "Room temperature" and "Room humidity" next to the heat maps Temperature and Humidity; `presence` and Presence sensors are two rows. Merging each pair behind an Options style choice is possible, not done.
- The heat-leak card was the legend of the Heat leaks layer, so it is now the legend chip (not a notice); open-window alerts stay in the tray.
- History and Events are no Tools tiles; the Layers tile (Explore) and the pill replace them. New `ToolDef.tile` flag (false = palette row only). New primitive `Tabs` (`src/core/components/ui/tabs.tsx`).
- The Layers pill stays out of hud-left and the slots (own absolute container). On the regular layout `.app:has(.lchip) .hud-left` lifts the rail by one hit height while a key chip shows. In the phase 2 worktree the compass sat under the pill at bottom right on compact layouts; UxGlance moves the compass, I hid it with a CSS line in the worktree to measure. The portrait phone pill sits 80 px above the bar to clear the room strip: re-check after the rooms rail change.
- The History bar is cleaner: the jump row and the notes are one folded "Jump to a moment and notes" line.
- `runtime-scenarios.mjs`: layers go through the pill and the `None` row; History is the Y key.
- `.lp-bar` (a global class of the removed `layers-panel.css`) no longer leaks into the Link progress chip.
- Not verified: the tray's Esc order with the sheet and the bar both open on a compact screen (the bar is its own `history` key, the sheet `layers`), screen reader output of the tabs, keyboard arrows on the tab list in a browser (unit-tested markup only), `npm run check` as a whole (typecheck, style check and the touched suites were run; the CSS ratchet script failed on another agent's deleted `telemetry-bar.css` at that moment).

## Phase 4: Notices

Method: the working tree in a git worktree under /tmp (dev server, a `VACUUM INTO` copy of the owner database), a scratch Home Assistant in front of `scripts/perf/fake-ha.mjs` that can switch an entity on, go down, delay or fail a toggle, headless Chrome 150 without WebGL (the 3D card shows), writes to Home Assistant blocked in the tab. Touch layouts were emulated with touch and a mobile viewport (Chrome did not report `pointer: coarse` in this setup, so the compact layouts force 44 px themselves). Rules and sources: [notices.md](notices.md).

| Metric | Before | After | How measured |
|---|---|---|---|
| Alert at 800x480 | banner 54 px | **51 px** (limit 56), one row, three labelled buttons beside the text | `.ntr` box with a leak alert, 800x480 |
| Alert on a 390x844 phone | 95 px (buttons wrapped under the text) | **67 px** with a "+1" chip (icon buttons of 44 px, title on its own line) | same, 390x844 |
| Alert on desktop (critical, text) | 54 px banner | 70 px banner (title, two text lines, actions) | same, 1366x768 |
| Surfaces that draw a notice | 9 (banner, offline strip and chip, inbox toast, update toast, scene toast, graphics notice, plan notices, sync banners) plus 3 chips | **1** tray; the bell and the save status light stay as indicators | code: `dashboard.tsx` hud-top has `NoticesTray` and `SyncStatus` only |
| Same notice shown twice | possible (offline strip plus chip, alert plus toast) | never: one `key` per subject, tested | `test/core/utils/notice-queue.utils.test.ts`; offline, leak and window alerts looked at together (one row, the rest behind "+N") |
| Expanded rows at once | up to 5 | **1** plus the count chip | DOM count with a leak, a window alert and Twin health: 1 row, chip "+2" |
| Auto-dismiss | per component, from mount | critical never; others after their `ttl` once shown, paused under the pointer | looked at: a failed toggle row gone after 11.5 s, kept for 12 s under the pointer, gone 11 s after release |
| Toggle feedback | the control waited for Home Assistant and the 400 ms poll; a failure turned the whole app "offline" | the row and the count change in the first sample (130 ms) while the server took 3 s; on failure it went back after 1.7 s with "Could not reach Home Assistant. Tried 1 switch." and Try again | sampled the room device row and the Lights count every 150 ms with the scratch server delaying or failing the toggle. The "before" is from reading the code, not measured |
| Offline | a 24 to 28 px strip that moved the whole HUD down, plus a chip | one critical notice with Try again, no layout shift | looked at: Home Assistant down, then up |
| First run | nothing | four step checklist (connect, link devices, link a room, theme), closes for good, 156 px at 800x480, two columns | looked at at 1366x768 and 800x480; remembered after reload |
| Unit tests | none for the tray | queue rules 10, first run 7, tray view 6, alert mapping 3, scene words 4, optimistic toggle 10, feedback store 1 | `npx vitest run` on those files |

Looked at: critical, warning and info rows in Neon, Daylight and High contrast at 1366x768; the count list; the Pi and phone alert; the first run card; the scene "did not run" row with Restore previous. Not looked at: graphics, update, inbox and Advisor notices (code path only), the plan Undo and sync conflict notices, Amber, Graphite and Blueprint, a real coarse pointer, screen reader output.

Decisions and deviations for the lead:

- Home health, Twin health and Advisor show only while there is something to say and wait behind the count chip ("All normal", "Twin 99" are gone from the HUD; Tools Insight still opens them). Twin counts as healthy from 90.
- The first run steps follow the assignment (connect, link devices, link a room, theme) rather than the plan's wording (map areas, sync devices, add a device).
- "Saving" and "Saved" stay as the status light next to the brand: a status, not a notice.
- The 24 to 28 px offline strip and the `.app.offline` layout shift were removed (compact-chrome.css and globals.css), so the HUD no longer jumps when Home Assistant drops.
- `--alert-h` and `html[data-alert]` are kept as the tray height contract for the compact bars below it.
- `SceneToast` stays for the mobile dashboard (`src/features/mobile` untouched); the tray uses the same words (`scene-run-text.utils.ts`).
- Runtime bench: not completed (see the lead's note in the report).

## Phase 6: Glance, rooms, compact polish

Method: the working tree (every agent's edits at that moment) synced into a git worktree under /tmp, `next dev` on a `VACUUM INTO` copy of the owner database, `scripts/perf/fake-ha.mjs` (150 entities), headless Chrome 150 with software GL at Eco, writes never sent. Chrome did not report `pointer: coarse` in this setup, so for the compact layouts the 44 px token was forced on `<html>` (`--hit`); rules written under `@media (pointer: coarse)` (the rail rows at 44 px) were not exercised. Coverage is the audit probe (8 px grid, `.chrome` surfaces) with the notices of the `hud-top` slot hidden (my scratch plan could not save, which raised a permanent notice that is not part of this phase).

| Metric | Before | After | How measured |
|---|---|---|---|
| HUD coverage 1366x768 Live | 36.5 % | **20.5 %** (target 22) | audit probe, mouse; includes the Layers pill and the heat card still on screen |
| HUD coverage 390x844 Live | 29.1 % | **20.6 %** (target 22) | audit probe, rooms chips row, strip, bar |
| HUD coverage 800x480 Live | 43.4 % | **32.1 %** (target 28, **not met**) | strip 40 px + bar 48 px are 18 %, the rooms column (128 px wide, 6 rooms) about 9 %, the rest is the Layers pill and the heat card of other phases; see the note below |
| Visible text under 11 px | 96 of 148 (1366x768) | **0 of 61** at 1366x768, 0 of 42 at 800x480, 0 of 30 at 390x844 | audit probe; 19 shorthand and 2 `font-size` rules of `globals.css`, 6 of `live.css`, 3 of `level-switcher.css` and others moved to `--fs-xs`; SVG compass letters now 11 px. The 3D room chips (23 px tall, 11 px text) belong to the scene |
| Tab stops before the mode bar | 25 (800x480) | **3 counted** on the phone and the Pi (two skip links, the plan chip; the glance strip is one stop with arrow keys); the first stop of every run was the Next dev overlay button | tab-order probe; the scene is now last in the DOM, so room chips and device markers come after the bar; the rooms rail and the right slot come after the bar too |
| Controls of the top row (desktop) | 15 cells (clock, lights, open, climate, real sky, time of day, weather, pressure, season, environment, declutter, cut-away, cinema, calendar, bell) | **7 cells** (clock above 1500 px, lights, open when a window is, climate, outside and power, calendar, bell) plus **Scene** | DOM |
| Room entered | focus tap, then the cube button (2 taps), Devices and Walk 2 more buttons per row | **1 tap** on the row; Walk is a button in the room sheet header; a row is one tab stop (it was four) | looked at on desktop (the room bar and docked list open) |
| Scene, sky, time and weather controls | desktop top bar menus plus the phone Tools "Scene and sky" view | one **Scene popover** (under the strip on desktop, a sheet with a half and a full detent on the compact layouts) opened by the strip button, Tools Explore and the palette; compass inside it (a small ring stays at the right edge on the regular layout) | looked at on desktop and on the phone strip |
| House now card | open by default beside the scene at 901 px and wider | on demand (tap the outside and power numbers), pinned only from 1600 px | looked at on desktop |
| Compact strip and bar heights at 800x480 | 44 and 56 px | **40 and 48 px** (`--strip-core`, `--dock-core`) | `.cstrip` and `.mode-bar` boxes |
| Unit tests | none | `roving.utils` 4, panel stack +2, sheet detents (sheet.utils) extended | `npx vitest run` |

Notes and decisions for the lead:

- 800x480 is 4 points above the target. What is left is the Layers pill and the heat card (phase 3, phase 4 turns the card into a notice) and the rooms column. A Pi with the heat card gone and an icon-only pill would land at about 28 %; otherwise the rooms column would have to collapse behind a button, which costs the one-tap entry the plan asks for.
- The level view toggle (All, Up to here, Only here) moved from the bottom centre into the Scene popover (a "Levels shown" group, multi-level homes only), not under the strip: it keeps the strip calm and the coverage low. It is now two taps.
- The calendar card (right column) and the House now card show without a tap only from 1600 px.
- The camera inset in Live (`live-inset.tsx`) shifts the picture on compact layouts only, from the sheets' reported insets; Room mode keeps its own framing. The runtime bench was not run for it (see below).
- Not verified: the half detent by touch drag, Esc ordering with two sheets, the Live camera shift with a sheet open (no screenshot of it), the amber, graphite, blueprint and daylight themes and High contrast for the new strip and popover, 1024x600, a 360 px phone, real touch, the runtime bench (`scripts/perf/runtime-bench.mjs`, layer-off scenario) and `npm run check:bundle`. Dead `.rail-walk` rules remain in `src/features/walkthrough/presentation/walk-hud.css`, and `docs/ux-icon-audit.md` still lists the removed rail buttons.

## Phase 5: Edit modes

Method: a `next dev` of the working tree in a git worktree under /tmp with a copy of the owner's database and the fake Home Assistant (150 entities), headless Chrome 150 with software GL, writes never sent, touch emulated with a coarse pointer. Looked at: Pi 800x480 (Plan, Plan with the wall tool, Furniture with the catalog, Furniture with a piece selected, Link with the entity browser), phone 390x844 (Furniture with the catalog, Plan with a flyout), desktop 1366x768 (Plan, Furniture with the catalog, Furniture with a piece selected and the inspector). Neon only.

| Metric | Before | After | How measured |
|---|---|---|---|
| Plan tool buttons | 15 tools + 9 buttons | 5 group buttons + the Plan menu (+ undo and redo on compact layouts) | `test/app/_shell/tool-rail.test.ts` |
| Editor controls lost | n/a | 0: every control of the old strip is walked against the rail, the Plan menu and the context bar (59 tests) | same test |
| Pi Furniture scene height (free area, catalog open) | 324 px (strip 44, edit strip 57, bar 55) | 392 px (strip 40, bar 48, no strip under the rail; UxGlance ships 40 and 48) | `.drawer.catalog` box 40 to 432 at 800x480 |
| Phone catalog: scene share of the height | 36 percent (sheet at 46 percent) | 38 percent sheet: scene about 47 percent (not measured with a screenshot after the change) | CSS arithmetic at 390x844 |
| Rail buttons on the Pi | strip scrolled sideways | 8 buttons of 44 px fit the 392 px column without scrolling | button boxes |
| Esc with a panel open in Plan (wall tool, Building panel) | closed the panel and ended the tool | first Esc closes the panel, tool stays; second ends the tool | real key events in the browser; `use-plan-keys.test.ts`, `use-furniture-keys.test.ts`, `escape-claim.utils.test.ts` |
| Two taps draw a room | drag only | works with touch (Room 15 drawn, undo enabled) | looked at; tests by UxTapAlt |
| Piece selected: inspector placement, regular layout | picture not moved | right panel, camera shifted so the piece stays clear | looked at |

Link progress chip: "0 of 26 devices linked" in the Link context bar and in the entity browser; a tap shows the next unlinked device (highlight and scroll, not arming).

Deviations and decisions for the lead:

- The Tools sheet keeps its Edit group (regular layout) next to the rail: search finds the tools and the sheet shows their keys. Drop it if you want one door only.
- The Link chip jumps to the entity row (highlight) instead of opening the Twin sync tab; Sync is its own Link rail button.
- `useFreeArea` and `ViewInset` now apply on the regular layout (rail and drawers report through `use-editor-insets.ts`); only edit modes report there, so Live is unchanged.
- Camera presets moved below the glance strip on the regular layout (they were under it).
- Not verified: the runtime bench for these scenes (no edit-mode scenario exists; run `scripts/perf/runtime-bench.mjs --scenarios panels,levels`), `npm run check`, other themes and High contrast, a real Pi, 1024x600, Daylight, the nudge pad and Link chip by touch, keyboard arrows in the rail (code only). `tools.registry.test.ts` has 2 failures from phase 3 (History moved).
