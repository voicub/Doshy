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
