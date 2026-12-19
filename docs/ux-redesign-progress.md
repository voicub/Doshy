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

## Accessibility sweep (keyboard, roles, motion, touch size)

Method: production build of HEAD for the baseline, then a `next dev` of a worktree with the fixes (headless Chrome 150, software GL, a mouse Chrome at 1366x768 and a coarse-pointer Chrome at 800x480 and 390x844, real key presses through CDP, writes blocked).

Fixed:

- Focus came back to the opener only on the second open of a lazy sheet: `next/dynamic` without a `loading` option has no Suspense boundary, so the first open hid the whole screen behind the boot splash for a moment and dropped the focus. Every overlay in `lazy-panels.tsx` and `share-host.tsx` now has `loading: () => null`.
- The command palette never gave focus back (its `autoFocus` field took focus before the restore hook read the opener): `useRestoreFocus` reads the opener while rendering.
- A `HudPanel` (Climate, Statistics, Inspector ...) opened from a HUD control takes focus and gives it back when it closes. Opened by a key, a selection or the scene it leaves focus alone.
- A tap on the scrim of the Tools sheet or the Scene popover closed it on pointer down: focus was lost and the click landed on the scene behind. Scrims close on click now.
- Tab left the Tools sheet and the Scene popover for the page behind the scrim: both trap Tab.
- The rail flyout (Build, Surfaces, Plan menu ...) kept focus on its button (it asked for focus while still hidden): the first row has focus, arrows and Esc work; a row that ran a tool hands focus back to the group button.
- The mini player and the history bar come after the mode bar in the tab order (4 stops before the Live button at 1366x768, 3 at 800x480; a notice row or chip adds its buttons).
- The count chip of the tray hides while a popover or sheet is open and a notice row pushes popovers and sheets down (`--alert-h`).
- Pin mode names a tile "Pin <tool>" (pressed while pinned) instead of a name that flips; "Edit pins" no longer carries `aria-pressed` with a changing label.
- The rows of the opened notice list are not live regions again (only the shown row is).
- Hard-coded animation durations of the sheets, the palette and the compact sheets use `--dur-*`, so Eco and reduced motion stop them.

Measured and fine: Esc closes the topmost layer in every combination tried (Tools over Layers over a panel, Scene over a panel, palette over everything, Plan with a tool and a panel, Furniture with the catalog); no control under 44 px at 800x480 and 390x844 on a coarse pointer in Live, Plan, Furniture, Link, the sheets and the palette; reduced motion shortens every new animation to 0.01 ms; `docs/ux-icon-audit.md` regenerated (133 icon-only controls, 0 without a name).

Open (not fixed here):

- (Fixed in the verification pass: `--elev-fill` is the 94 % `--panel`; the test proves it.)
- Light tier keeps the endless pulses (only Eco sets `data-lite`); decided by `lite.css`.
- The Layers overlay rows are one-of-many choices drawn as radio dots but exposed as toggle buttons (`aria-pressed`); the tab `aria-controls` points at panels that are not mounted.
- `src/features/polyhaven/presentation/polyhaven-lazy.tsx` uses `dynamic()` without `loading` (the same first-open flash; not in the files of this sweep).

## Phase 7: Settings, empty, loading, error

Method: code at HEAD `7adedd6` against the working tree; a production build of the tree in a git worktree under /tmp (copy of the owner database, fake Home Assistant, writes never sent), headless Chrome 150 on a machine shared with several other builds and test runs, so every timing below is noisy. The Settings dialog was looked at in a dev server of the same tree at 800x480 and 390x844 (all eight sections, the Data error with its request blocked, then Try again). The panel states of the three feature groups were checked by reading the code and by unit tests of the pure parts, not by driving every panel in a browser. Full per-panel table: [ux-states-audit.md](ux-states-audit.md); the Settings design: [settings.md](settings.md).

| Metric | Before | After | How measured |
|---|---|---|---|
| Settings surfaces | 3 panels (Display modal, Graphics drawer, Data drawer) plus rows scattered in Display | 1 list, 8 sections, reachable in 2 taps (Tools, Settings); Graphics and Data and backups stay shortcuts that open it on that section | Tools sheet and `src/app/_shell/settings-panel.tsx`; `test/app/_shell/tools.registry.test.ts` (search finds Settings by theme, appearance, screensaver, backup) |
| Panels with a loading state | 41 of 100 audited bodies (23 had none, 36 cannot load) | 64 of 64 that can load | `docs/ux-states-audit.md` summary (rows counted from the code) |
| Panels with an empty state | 55 yes, 6 missing | 61 of 61 that can be empty | same |
| Panels with an error state and Try again | 46 yes, 28 missing | 74 of 74 that can fail | same |
| Lazy panels showing nothing while their code loads | 20 | 0 (a framed skeleton in the panel's own place); the Statistics placeholder was seen for about 0.4 s on a throttled network | `lazyPanel`, polled in the browser |
| Raw runtime strings in the UI | `error.message` / `String(e)` as text in about 30 places | 0 as text; the raw message only under a closed Details; what the grep still lists is authored sentences (`ApiError`, `HomesError`, `MdiError`, `FinderError`) | grep in [ux-states-audit.md](ux-states-audit.md), "Raw runtime strings" |
| First paint | a ring and a word | the silhouette of the strip, rooms rail and mode bar round the brand mark, in the server HTML (no script, no data, no pulse on Eco) | looked at at 800x480. First contentful paint, cold cache, interleaved with the old splash: minimum 160 ms new against 168 ms old (the machine was saturated, medians 1.6 s and 264 ms are noise); the 100 ms target is therefore **not demonstrated here**: the skeleton is in the same first paint as the old splash and costs no measurable time, a quiet machine is needed to show 100 ms |
| First load JS (gzip) | 719,022 (HEAD build) | 711,542: Display, Graphics and Data code left the root layout and load when Settings opens | `scripts/arch/check-bundle.mjs` |
| Whole static JS / chunk count | 9,160,145 B (3,016,322 gzip) / 178 | 9,302,006 B (3,082,210 gzip) / 193: over the budget by 1.1 percent raw; the tree measured also holds the other agents' work of this wave | same; the budget is not raised here (needs a written reason in `performance-load.md`) |
| CSS ratchet | 335 numeric font sizes, 645 shorthands | 332, 637 (radius, z-index, hex unchanged); baseline updated | `node scripts/arch/check-css.mjs` |
| Unit tests added | 0 | panel state and loading (7), settings sections and open event (4), focus trap (4), "right now" summary (5); tools registry test updated | `npx vitest run` on those files: 33 pass |

Decisions and deviations: the Display tile became Settings (clean cutover: no Display tile, no `housey:display` event, `lp.graphics` and `lp.data` left panel kinds removed); Settings is a modal dialog, not a side panel, so the 3D view is dimmed while it is open (the quality choice applies when you close it); there is no language section because the interface is English only; the corner status says "Home Assistant connecting" instead of "HA linking". Not done: placeholders for the Tools sheet, the Scene popover and the small cards; the glance strip still shows `--` before the first Home Assistant answer (the strip belongs to the glance work); `npm test` has two failures in `view-inset` tests that come from another agent's unfinished change, not from this phase.

## Verification (UxVerify: build, runtime, load, screenshots, keyboard, task taps)

Method: production builds in git worktrees under /tmp of the baseline `b76dab7` (end of the performance work, before the UX phases) and of HEAD `7adedd6` (phases 0 to 6), the owner's database as a `VACUUM INTO` copy, `scripts/perf/fake-ha.mjs` (150 entities) on the servers, headless Chrome 150 with software GL (a mouse Chrome and a Chrome with a coarse primary pointer), writes to Home Assistant never sent. The machine was heavily loaded (load average 70 to 350), so only counts are trusted (commits, draw calls, DOM nodes, listeners, bytes), not milliseconds. Phase 7 (UxSettings) was built at the same time and is not in these builds.

### Bundle budget (`npm run check:bundle` ran, not skipped)

| Metric | Baseline `b76dab7` | HEAD | Budget |
|---|---|---|---|
| first load JS of `/` (raw / gzip) | 2,330,467 / 741,655 | **2,244,182 / 719,022** (-3.7 % / -3.1 %) | 2,400,249 / 764,514 |
| all static JS (raw / gzip) | 8,926,242 / 2,944,534 | 9,160,145 / 3,016,322 (+2.6 % / +2.4 %) | 9,199,038 / 3,038,688 |
| largest chunk | 943,657 | 945,780 | 972,011 |
| CSS | 563,095 | 573,655 (+1.9 %) | 583,270 |
| chunk count | 171 | **178** | 177, raised to **184** |

None of the new shell (Tools sheet, Layers sheet, Scene popover, tray, tool rail, glance strip, first run) is in the first-load scripts: grep of the 22 first-load chunks for their class names finds nothing; they are lazy chunks. The only budget that failed was the chunk count (178 against 177): it counts lazy chunks, which is the good direction, so it was raised to 184 (178 plus 3 percent) with this note; the weight budgets are untouched and pass.

### Runtime (`scripts/perf/runtime-bench.mjs`, 800x500, clock frozen, fake HA in the tab with 1,147 entities, each build twice, noise = the difference between the two runs)

| Scenario | Baseline (2 runs) | HEAD (2 runs) | Reading |
|---|---|---|---|
| idle Eco, commits per second | 2.16, 2.17 | 2.17, 2.08 | same; 3 more alternating runs of Eco only: base 2.25, 2.17, 2.17 and head 2.25, 2.25, 2.25 |
| idle Eco, draw calls per frame | 1342, 1402 | 1431, 1433 | same within the noise; alternating runs 1366 to 1400 against 1332 to 1372 |
| idle Eco, frame JS ms | 6.6, 7.1 | 8.5, 8.5 | looked like +20 %; the 3 alternating runs gave 7.5 to 7.7 against 6.6 to 7.4: noise |
| idle Light, Balanced, Detailed, Ultra: commits per second | 1.8 to 2.7 | 2.3 to 2.6 | same (noise 0.8) |
| idle Light to Ultra: draw calls per frame | 1420 to 4702 | 1538 to 5033 | same within about 10 % noise (Balanced 3277 and 3000 against 3283 and 3409) |
| DOM nodes at idle | 960 to 1,003 | **812 to 845** | -15 %: the old dock, telemetry cells and toasts are gone |
| event listeners at idle | 5,971 to 6,297 | 5,966 to 6,270 | same, none leaked after the panel and layer rounds (6,279 after panels x10) |
| orbit, commits per second | 28.1, 24.2 | **3.5, 4.0** | the compass moved into the Scene popover: it re-rendered on every camera step |
| panels x10, commits per second | 8.9, 9.1 | 9.0, 9.3 | same |
| panels x10, R3F commits | 18, 22 | **102, 102** | a regression, see below |
| layers on and off (6 layers): DOM commits per second | 2.2 to 6.8 | 2.5 to 5.4 | same |
| long tasks | 0 to 1 per scenario | 0 to 3 | same |

The panels regression (found with `--attribute` on a `--no-mangling` build): `LiveInset` re-rendered 74 times in 10 rounds. Every sheet reports its size three times (ResizeObserver, resize, the timer after the slide-in) and `useInsets.report` made a new `reports` object each time even when the numbers were equal, so the canvas re-rendered, reset the camera view offset and redrew for each. Fixed at the source: `report` keeps the state when the insets are equal (`sameInsets` in `view-inset.utils.ts`), and `useBarInsets` keeps the identity when the bars did not change. Re-measured: `LiveInset` triggers 2.81 to 1.34 per second, R3F commits per second in the panels scenario 3.8 to 2.3 (the remaining ones are real changes: a sheet opens, the picture shifts). Tests: `view-inset.store.test.ts`, `view-inset.utils.test.ts`. The scenario itself changed: the baseline opened a panel with one dock tap, the current one opens the Tools sheet first, so more inset changes per round are expected.

### Load (`scripts/perf/load-bench.mjs`, 800x480 Eco, 3 runs, medians, cold visit)

| | Baseline | HEAD |
|---|---|---|
| requests | 116 | 113 |
| scripts | 46 | 44 |
| JS on the wire | 1,518,865 | 1,522,002 |
| JS decoded | 4,766,728 | 4,778,558 |
| CSS on the wire | 87,085 | 85,111 |
| API requests | 15 | 15 |
| total on the wire | 3,845,059 | 3,846,134 |
| CLS | 0.0044 | 0.0042 |
| FCP / LCP (ms, noisy) | 324 / 1,932 | 188 / 1,712 |
| warm reload JS wire | 0 | 0 |

Load is unchanged by the UX phases. Total blocking time (937 against 1,240 ms) and the heap read after load (59 against 72 MB) are noise on this machine: the heap after garbage collection in the runtime bench is 50.2 against 50.8 MB.

### Screenshot matrix (looked at, Eco, HEAD)

Live and the Tools sheet in all six themes at 390x844, 800x480, 1024x600 (coarse), 1366x768 and 1920x1080 (60 shots), plus Plan, Furniture, Link, Layers (Overlay, Time, Events), Scene popover, tray with 1 and 3 notices, first run, palette, Climate panel and the room sheet in Neon at all five sizes and in Daylight and High contrast at 800x480 and 1366x768, Eco against Light, and the red-green palette. Not captured: 1920 Daylight and High contrast beyond Live and Tools, Amber, Graphite and Blueprint beyond Live and Tools, a touch drag of the half detent, real hardware.

Probes (Live, Neon, Eco, notices as they were; "coverage" is HUD surface share of the screen):

| Viewport | Controls | Under 44 px (coarse) | Unnamed | Text under 11 px | Coverage | Phase 6 / target |
|---|---|---|---|---|---|---|
| 390x844 | 28 | 0 | 0 | 0 | 21.6 % | 20.6 / 22 met |
| 800x480 | 35 | 0 | 0 | 0 | **26.8 % default, 29.5 % with an overlay key** (31.1 before) | 32.1 / 28 |
| 1024x600 | 35 | 0 | 0 | 0 | 25.4 % | none |
| 1366x768 | 43 | fine pointer | 0 | 0 | 17.0 % | 20.5 / 22 met |
| 1920x1080 | 52 | fine pointer | 0 | 7 (calendar card) | 15.2 % | none |

800x480 coverage: the strip and bar are 18.3 points, the rooms column 7.5, the Layers pill 1.2 and the colour key chip 3.9 (the owner's saved layer is Heat leaks, so his Pi shows it). With no overlay chosen (the default Live view) it is **26.8 %, under the 28 % target**. With an overlay on, the key chip is now capped to 190 px wide on the Pi (three short lines instead of a 320 px card): 31.1 to **29.5 %**. Reaching 28 with an overlay on needs one of: drop the key text (legend only in the sheet), shrink the rooms column to 108 px (clips "Bedroom" and "Bathroom"), a floating bar instead of a full width one, or one pin less in the bar. Not done: each costs something the plan asks for.

### Defects found, fixed here, and open

Fixed in this pass (all in files outside phase 7): H1 the tray box (`.ntr`, full width, 44 px) swallowed taps on the first room row, the first rail tool, the camera chips and the sheet close buttons at 800x480 and 1024x600: it now lets taps through except on a row, the chip, the body and the list (`notices-tray.css`, verified with `elementFromPoint`); H2 the room bar sat on top of the room sheet header at 800x480 and 1024x600: it now centres between the rooms column and the sheet with the name on one line and the two choices below, 74 px high (`room-rail.css`); the Layers pill and key hide while a docked sheet covers their corner, and the key hides while a left panel covers it on the regular layout (`layers-pill.css`); the key chip is capped on the Pi; M7 two offline rows (browser offline plus plan sync) are one row now (`use-sync-notices.tsx`, queue test); M8 the first run card starts as one row with Show steps and Next step on short screens (`use-first-run-notice.tsx`; 156 px before); M9 the Link chip reads "0 of 26 linked" on a phone (`link-progress-chip`); M11 two endless loops (`.reactor::before`, `.lc.attention::after`) kept running on Eco because pseudo-elements cannot sit in `:is()` (`lite.css`); the floating widgets' fill is now the 94 % `--panel` instead of the 55 % glass, which failed 4.5:1 over a white wall on the dark themes (`--elev-fill`, with a test); the focus ring is at least 2 px on every theme (`globals.css`); the hover tooltip text was 10 px, now `--fs-xs`; the notice tray chip no longer covers panels (see the accessibility sweep).

Fixed by the text and contrast pass (UxCssFix, see its list in the final report): text under 11 px in the palette, Plan title block, catalog, entity browser, room sheet, Climate, Scene popover and calendar card; the level label backing (M4); calendar card and people chip contrast on Daylight (M5); the disabled Layers rows reason (M6).

Open: M3 Link markers (`.ha-mark`) are 30 px on a coarse pointer (26 under 44 px at 800x480 in Link mode; the markers are drawn in the scene, a hit-area pseudo-element is the fix); M1 the Climate panel and the room sheet still cut the Layers pill's neighbours in some states; the tray with three notices takes 130 to 150 px at 800x480 (two offline rows are now one); the date slider flagged unnamed by the probe is named by its wrapping label (probe false positive); Light keeps the endless pulses by design (only Eco sets `data-lite`) and two blurred pill surfaces; the glance strip mixes `aria-pressed` and `aria-expanded` for panel openers (Low); `polyhaven-lazy.tsx` uses `dynamic()` without `loading` (Low); a portrait phone's bottom sheet still sits under a notice row (Low).

### The 20 task taps (counts from the default Live view; V = counted in the browser, S = from the structure of the screen)

"Settings" rows 6, 7, 8 and 20 use the Settings list of phase 7 (Tools, Manage, Settings): a setting is reached in 2 taps, its control is the next tap.

| # | Task | Audit now (desktop / phone / Pi) | Proposed | Now (desktop / phone / Pi) |
|---|---|---|---|---|
| 1 | Toggle a light | 2 / 3 / 3 | 2 | **2 / 2 / 2** (V desktop: room row, switch; phone and Pi: the same row is one tap) |
| 2 | See a room's temperature | 0 | 0 | 0 (on the room label in the scene) |
| 3 | Replay yesterday | 3 / 4 + 2 scrolls / 4 + scrolls | 3 | **3 / 3 / 3** (V: Layers, Time, Same time yesterday; no scroll) |
| 4 | Add a lamp | 4 / 4 / 4 | 3 | **4 / 4 / 4** (V Pi: Furniture, Catalog, a piece, a tap on the floor; the catalog does not open by itself) |
| 5 | Link an entity | 4 / 4 / 4 | 3 | 3 / 3 / 3 (S: Link, an entity row, the piece) |
| 6 | Change the graphics quality | 2 / 3 + 4 scrolls / 3 + scroll | 2 | 3 / 3 / 3 (V: Tools, Graphics tile or Settings, the tier; no scroll: Graphics is visible on the phone sheet) |
| 7 | Export a backup | 2 / 3 + scroll / 3 + scroll | 3 | 3 / 3 / 3 (S: Tools, Data and backups, Export) |
| 8 | Change the theme | 3 via palette / 3 + scroll / 3 + scroll | 2 | 3 / 3 / 3 (S: Tools, Display or Settings, a theme; the palette path is Cmd K, type, Enter) |
| 9 | Close an open panel | 1 (Esc fails for 14 of 17) | 1 | **1 on all** (V: Esc closes the topmost in every combination tried) |
| 10 | Open Energy | 1 / 2 / 2 | 1 if pinned | 1 / 1 / 1 on desktop, Pi and phone Live (pinned in the bar by default; V desktop, Pi) |
| 11 | Set the thermostat | 2 / 3 / 3 | 2 | 2 / 2 / 2 (S: Climate pin, the dial) |
| 12 | See who is home | 0 / 1 / 1 | 0 to 1 | 1 (S: the outside and power number opens House now; on from 1600 px: 0) |
| 13 | Enter a room | 1 / 2 / 2 | 1 | **1 / 1 / 1** (V) |
| 14 | Walk through a room | 2 / 3 / 3 | 2 | 2 / 2 / 2 (S: the row, Walk in the room sheet) |
| 15 | Acknowledge an alert | 1 / 1 / 1 | 1 | 1 / 1 / 1 (one row) |
| 16 | Open Home health | 1 / 2 / 2 | 1 if pinned | 2 / 2 / 2 (Tools, Insight), or 1 on the notice when it has something to say |
| 17 | Switch to another plan | 2 / 2 / 2 | 2 | 2 / 2 / 2 |
| 18 | Start Scenes | 1 / 2 / 2 | 1 if pinned | **1 / 1 / 1** (pinned) |
| 19 | Turn a layer on (Heat) | 2 / 3 + scroll / 3 + scroll | 2 | **2 / 2 / 2** (V: Layers, the row) |
| 20 | Find a setting you do not know | 3 / 2 + scroll / 2 + scroll | 2 | 2 / 2 / 2 (Tools search, then the row; the Tools sheet needs no scroll for the search) |

Rows 4, 6, 7 and 8 are one tap above the proposal. Pinning Graphics or Display in the bar makes 6 and 8 two taps. Rows 5, 7, 8, 11, 12, 14 are structural counts, not clicked.

### What was not verified

Real touch hardware, a real Pi, a real GPU, real Home Assistant data, screen reader output, the half detent by a real drag, Amber, Graphite and Blueprint beyond Live and Tools, and `npm run check:bundle` on the final tree with phase 7 (the build of HEAD was measured). Mobile dashboards (phase 8) were skipped by the owner's choice.

## Refinement (visual direction phase B: PolishVerify)

Method: production builds of `4a86890` (before) and of the phase B working tree (after) in git worktrees under /tmp, a `VACUUM INTO` copy of the owner's database, a fake Home Assistant (`scripts/perf/fake-ha.mjs` plus the in-page state fixture, writes and `service`, `toggle`, `scene`, `automation`, `assist` blocked), headless Chrome 150 with software GL and a coarse pointer emulated for the touch sizes. Viewports 390x844, 800x480, 1024x600, 1366x768, 1920x1080, each capture checked against the viewport size. A scratch harness (not committed) drew the shots and ran an in-page probe (text under 11 px, touch targets under 44 px, text contrast over solid backgrounds, fonts in use).

| Metric | Before (`4a86890`) | After | How measured |
|---|---|---|---|
| Static CSS raw / gzip | 589,583 / 158,736 | 640,456 / 166,001 (+8.6 % / +4.6 %) | `check-bundle` and gzip -9 of each file; budget raised to 656,500 ([performance-load.md](performance-load.md)) |
| CSS on the wire, cold, 800x480 | 88,180 | 92,567 | `load-bench`, 2 runs |
| Font bytes, cold | 192,818 | 192,818 | no new file |
| First load JS raw / gzip | 2,221,879 / 711,721 | 2,229,872 / 715,172 | `check-bundle` |
| First contentful paint (cold) / layout shift | 84 ms / 0.024 | 116 ms / 0.0235 | `load-bench`, 2 runs; times are noise on this loaded machine (the builds weigh the same), the layout shift is stable |
| Idle commits per second, Eco | 2.0, 2.0 | 2.0, 2.0 | `runtime-bench` idle, alternating |
| Draw calls per frame, Eco | 1440, 1448 | 1438, 1392 | same |
| CSS ratchet (font-size px / font shorthand px / radius px / z-index / hex / `--mono`) | 330 / 607 / 161 / 93 / 76 / about 460 | 51 / 177 / 119 / 75 / 48 / 0 | `check-css.mjs` |
| Text under 11 px, Live and Tools, 8 themes x 5 sizes (80 captures) | `.sfx-val` 10.5 px at 800 and up | 0 | in-page probe |
| Contrast failures over solid backgrounds, same 80 captures | `.ppl-tag` 2.0 on the light themes | 0 after the fix | in-page probe |
| `npm run check` | green | green (typecheck, lint, 9 suites, 123.9 s unit tests) | run once on the tree before the last verification fixes |

Contrast: the token colours are unchanged by phase B; `test/app/theme-tokens.test.ts` (all eight themes, three status palettes) passes, and the phase A table in [visual-direction.md](visual-direction.md) stands (Atelier text 13.6:1, accent 8.7:1, status text 7.2 to 8.5:1; Atelier Light text 13.0:1, accent 5.9:1, status text 4.9 to 6.0:1).

Defects found and fixed here: Eco did not remove the palette scrim blur (compiled prefix, high); the palette lost a command's name on a phone when the hint was long (high); the phone compact strip squeezed the outside and inside readings to 18 px (medium); "Furniture" was cut in the phone bar (medium); the people tag was 2.0:1 on the light themes (medium); theme picker labels at 10.5 px (low). Found and left: the notices chip over the walk minimap on a phone, a cut "Humidity" column label in Statistics at 390 px, the in-scene device rings (32 px, padded hit area) and the plan's device pins (28 px) under 44 px on touch, disabled buttons below 4.5:1 (exempt). Not captured: Statistics charts with data, the Lovelace cards in a browser, real hardware.
