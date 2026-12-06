# UX redesign plan

Status: **phases 0 to 7 are built and verified; phase 8 (mobile dashboards) is skipped by the owner's choice.** Numbers per phase and the verification pass (bundle, runtime, load, screenshot matrix, keyboard sweep, the 20 task taps) are in [ux-redesign-progress.md](ux-redesign-progress.md). Accepted deviations: one overlay layer at a time (phase 3), the Link progress chip jumps to the entity row (phase 5), Pi coverage 26.8 percent by default and 29.5 with an overlay key (target 28), Add a lamp stays at 4 taps (target 3), the first run steps follow the owner's list (phase 4). What remains: real hardware checks (Pi, touch, screen reader), Link marker touch size, the remaining wording of the sections below is the original plan text. It answers [ux-audit.md](ux-audit.md) (finding ids N1, A1, L2 ... refer to it), uses the system in [design-system.md](design-system.md) and is shown in the clickable prototype [ux-prototypes/index.html](ux-prototypes/index.html) (open it from disk; phone, Pi and desktop frames, themes, a "Today" toggle that shows the current screen for comparison). Implementation is phase 2 of the engagement and starts after the owner has judged the direction.

It is an **evolution, not a rewrite**: the Doshy isometric HUD, the themes, the quality tiers, the kiosk and the Pi stay first-class; the saved plans, the catalog and the database are untouched. What changes is how the HUD is organised.

Previews of the prototype (the real screens are in the HTML file, interactive). Today versus proposed, same fixture and size: the desktop Live view today is [desktop-live.webp](ux-prototypes/shots/desktop-live.webp) and the proposal with the Layers sheet open is below; the phone Tools sheet and the Pi Furniture catalog follow.

![Desktop, Layers sheet](ux-prototypes/shots/proto-desktop-layers.webp)
![Phone, Tools sheet](ux-prototypes/shots/proto-phone-tools.webp)
![Pi 800x480, Furniture catalog](ux-prototypes/shots/proto-pi-catalog.webp)

## 1. Diagnosis in four lines

1. The HUD grew by adding an icon and a floating widget for every feature. Today the default Live view has 118 controls, 27 dock icons, a five-piece stack in the bottom centre and HUD surfaces over 29 to 43 percent of the picture (N1, N2, N4).
2. The compact layout already found the right pattern (strip, bottom bar, sheet) but its menu is one 4.6 screen list and the regular layout never adopted the same discipline (N3, N6).
3. Small things break the Pi first: a duplicated alert takes a quarter of the height, the text is 9.5 to 11 px, a third of the height is toolbars (A1, L1, N7).
4. The system underneath is colour only: no type, space, radius, elevation or motion scale, so every new feature restyles itself (D1).

## 2. Principles

1. **The house is the product.** Default chrome covers at most about a fifth of the picture; panels cover more only while you use them.
2. **Three tiers.** *Glance* (always visible, five things at most), *Act* (one tap away, in context), *Everything else* (the Tools sheet and the command palette).
3. **One thing, one door.** Every feature has one canonical entry; any other entry (a pin, a palette row, a hotkey) opens the same thing.
4. **One panel per edge.** Esc, the close button, a tap outside and the back gesture always close the topmost; on touch the panel is a sheet.
5. **Same model on every screen.** Desktop is the compact layout with more room, not a different product: the same mode bar, the same Tools, the same Layers, the same notices.
6. **Touch first, pointer enhanced.** 44 px targets, labels not only icons, nothing that needs hover.
7. **Read from two metres.** Nothing under 11 px, text on the picture always on a backing, status never by colour alone.
8. **Disclose progressively.** Plan, Furniture and Link are editing tools: they are one tap from Live but do not share its chrome.
9. **Keep what the owner built:** theme tokens, tiers, kiosk defaults, hotkeys, the palette, saved data.

## 3. Alternatives considered

**A. Declutter inside the current model (recommended).** Keep the four modes and the 3D-first HUD; replace the icon wall with a labelled mode bar plus one Tools launcher and pins; merge Layers, History and Events into one Layers sheet; unify alerts and toasts into one Notices tray; regroup the edit tools; add the missing design tokens. *Pros:* each step ships alone, no data or route changes, the Pi and the phone gain most, the owner's muscle memory mostly survives (hotkeys, palette, mode names). *Cons:* a dozen features move one tap deeper (mitigated by pins and search); it is many medium changes, not one big one.

**B. Split Live from Studio.** Make Live a clean wall and phone dashboard (three tabs: Home, Rooms, Energy, in the mobile-dashboard language) and move Plan, Furniture and Link into a separate Studio route with its own chrome. *Pros:* the clearest mental model, the lightest kiosk, one design language. *Cons:* two products to maintain, loses the 3D-first Live that is Doshy's identity, a large rewrite that touches routing, state and every shell component, and the owner uses the Live view to edit as well.

**C. Command-first, minimal chrome.** Almost no persistent UI: everything through the palette and radial or contextual menus on scene objects. *Pros:* maximum picture. *Cons:* poor discoverability, hostile to touch and to a kiosk with no keyboard, and a regression for people who do not know what to type.

**Recommendation: A**, taking from C the contextual inspector and the palette as the power path, and from B the idea that the wall display stays a separate, minimal mode (it already is: [wall-display.md](wall-display.md)). A is the only option that improves the audited Pi, phone and desktop problems without risking saved data and that can be split among agents by feature folder.

## 4. Information architecture

```
Scene (3D or plan)               never covered by more than ~22 percent by default
 |
 +-- Glance: strip (connection, time, five live numbers, bell) + Rooms rail
 +-- Mode bar: Live | Plan | Furniture | Link  [pins]  Tools  (Cmd K on desktop)
 +-- Context: Notices tray, Layers pill (Live), tool rail and inspector (edit modes)
 +-- One panel or sheet at a time per edge:
       Tools -> Home | Control | Insight | Explore | Manage (search on top)
       Layers -> overlay (one at a time) | Time (history) | Events
       Room sheet, device card, inspector, catalog, any tool
 +-- Command palette: the power path (rooms, devices, tools, themes, Ask)
```

### Where every current thing goes

| Today | Target |
|---|---|
| Dock: Live, Plan, Furniture, HA | Mode bar, same four, "HA" renamed **Link** (owner decision, section 11), always visible, 4 modes plus Tools |
| Dock feature icons (Entities, Climate, TV, Statistics, Scenes, Routines, Home health, Twin health, Advisor, Media, Energy, Sunlight, Night sky, Map, Walk; History moves to the Layers sheet) | **Tools sheet**, five labelled groups; up to six pins in the mode bar on desktop and four on the Pi; on the phone the pins are the first row of the Tools sheet (the bar keeps its five slots). Defaults: Scenes, Climate, Energy (phone, Pi); Scenes, Climate, Energy, Statistics (desktop) |
| Dock globals (Plans, Mobile, Maintenance, Data, Share, Graphics) and the compact menu's Settings | Tools group **Manage**; Display and Appearance added (N5); one **Settings** entry of that group opens the section list |
| Layers button, Layer segmented, Show segmented, History button, Time chip, Events button, layer legends, "Heat leaking out" card | **Layers pill** (bottom left, Live only) opening one **Layers sheet** with three tabs: Overlay, Time, Events. Legend under the pill. The heat-leak card becomes a notice |
| Telemetry bar cells (15) | Glance strip: Lights, Open, Climate, Outside, Power, bell. Sky time, season, holiday, weather, declutter, cut-away, cinema move to a **Scene** popover (one button at the right of the strip) |
| House now card (right) | Panel opened from the glance numbers (as on compact today); pinned open only at 1600 px and wider |
| Room rail with Enter, Devices, Walk icons | Rooms rail on a backing; tap = enter the room (one tap), the Devices list opens as the room sheet, Walk is a button in its header |
| Alert banner, inbox toast, update toast, graphics notice, scene toast, sync status, plan notices, health chips, twin chip, advisor chip | **Notices tray** (section 6) |
| Plan tools (15) and plan actions (9) | Tool groups (6 buttons) in a tool rail plus a **Plan menu** for file-like actions |
| Compact menu (16 tiles, scene section, settings: 4.6 screens) | The same **Tools sheet** as desktop: search, pins, five groups, about 1.6 screens |
| Command palette | Kept. Empty state shows Recent, Suggested (Scenes, Layers, Theme) and the nearest rooms instead of 12 "Focus ..." rows |

## 5. Navigation per breakpoint

### Phone, 390x844 (portrait, coarse)

```
+----------------------------------+
| o 17:20  Lights 7/13  Open 1  (B)|  strip 44: connection, time, 3 numbers, bell
+----------------------------------+
|                                  |
|                                  |
|              scene               |
|                                  |
|                        [Layers]  |  pill, 40 high, thumb zone right
| +-------+ +-------+ +-------+    |  rooms strip, 60 high, swipe
| |Living | |Hall   | |Office |    |  tap = enter the room
| |22.4   | |21.4   | |23.1   |    |
| +-------+ +-------+ +-------+    |
+----------------------------------+
| Live  Plan  Furniture  Link Tools|  bar 56, icon over label, pins hidden
+----------------------------------+
```

- No Menu button in the strip: Tools in the bar is the single door (fixes N9 structurally).
- One notice row (44) under the strip when something needs attention; critical ones expand to 88 with two buttons.
- Sheets have three detents (peek 25 percent, half, full); the scene keeps the selected object visible above the sheet (a camera inset); the edit tool strip hides while a sheet is open.
- Tools sheet: search field, "Pinned" row, then groups as three column tiles with labels.

### Pi 7 inch, 800x480 (landscape, coarse, kiosk)

```
+--------------------------------------------------------------+
| o 17:20  Home  Lights 7/13  Open 1  Climate 21.4  (B)  Scene |  strip 40
+--------+-----------------------------------------------------+
| Living |                                                     |
| 22.4   |                                                     |
| Hall   |                    scene                            |
| 21.4   |                                                     |
| Office |                                         [Layers]    |
| 23.1   |                                                     |
+--------+-----------------------------------------------------+
| Live   Plan   Furniture   Link        Scenes  Climate   Tools|  bar 48
+--------------------------------------------------------------+
```

- Scene height 392 px against 324 px today in Furniture (480 - 40 - 48, no separate tool strip): +21 percent.
- Edit modes: the left column becomes the tool rail (groups with labels, 52 px each); the Rooms rail is not needed there.
- Panels and sheets open on the right at 380 px, the scene stays visible on the left.
- A notice is one 44 px row; a critical one is 64.
- Text never below 12 px in the rail; room name 14 px.
- The wall display slideshow and Eco rules are unchanged ([wall-display.md](wall-display.md)).

### Tablet and small laptop, 1024x600 to 1280x800

Same as the Pi with the bar and the rail wider, the rail 190 px, pins up to five. This is the layout of 1024x600 today (compact, small); at 1280 and wider with a mouse the desktop layout applies.

### Desktop, 1366x768 and up

```
+------------------------------------------------------------------------------+
| DOSHY [Home v] o     Lights 7/13  Open 1  Climate 21.4>22  Out 9C  Power  B Scene v |
+----------+-------------------------------------------------------------------+
| Rooms    |                                                                   |
| Living   |                                                                   |
|  22.4    |                              scene                                |
| Hall     |                                                                   |
|  21.4    |                                                                   |
| Office   |                                                                   |
| ...      |                                                                   |
| [Layers] |                                                                   |
+----------+-------------------------------------------------------------------+
|     Live | Plan | Furniture | Link   |  Scenes  Climate  Energy  Stats   Tools  Cmd K |
+------------------------------------------------------------------------------+
```

- Mode bar: 4 modes, up to 6 pins, Tools and the palette, so at most 12 elements and 11 by default (27 icons today, 37 in Plan mode); the Layers pill sits beside the rail, not in the bar.
- Right side is empty until you open something; the opened panel is 400 px and replaces the previous one on that edge.
- At 1600 px and wider the House now card may stay open on the right.
- Left rail and every text over the picture sits on `--scene-text-bg` (L2).
- Esc always closes the topmost panel (N3).

## 6. Screen by screen

**Live.** Glance strip, Rooms rail, Layers pill, mode bar, Notices tray; nothing else floats. Tapping a device marker toggles lights (one tap) and opens the card on a long press or on the second tap for anything else. The compass moves into the Scene popover (a small compass stays at the right edge on desktop only). The level switcher and view toggle ("Level view") stay as a compact segmented control under the strip. *Fixes:* N1, N2, N4, L2.

**Layers sheet.** One list "Show on the house", one active at a time: None, then Climate (Temperature, Humidity, CO2, Light, Noise), People (Presence), Energy and utilities (Power, Circuits, Water, Network, Wi-Fi), Analysis (Overheating, Heat leaks). The Time tab holds the history scrubber (Now, 24 hours, 7 days, 30 days) and Replay; the Events tab holds the event feed with its filters. A legend sits under the pill while a layer is on. Heat-leak and Wi-Fi settings (strength, loss correction, wind) live in an "Options" disclosure of the layer, not in the main list. *Fixes:* N2, D3.

**Notices tray.** One component, in the `hud-top` slot, replacing the banner, toasts and chips. Priority: critical (alarm, leak, smoke, offline) over warning (window left open, battery) over info (sync, update, Twin health, advisor). Rules: at most one expanded row (44 px, 64 for critical) plus a count chip "+2"; a notice is never shown twice (A1); actions are inline (Acknowledge, Snooze) with Details inside the row; the chips for Home health, Twin 99 and Advisor become entries in the count chip's list. The yellow full-width banner survives only for critical. *Fixes:* A1, N4.

**Plan mode.** Tool rail (left; bottom strip on portrait phones): Select, Build (Wall, Room, Door, Window, Pillar, Stairs opening), Surfaces (Paint, Garden, Garden lines), Measure (Ruler, Notes), Systems (Pipes, Circuits, Wi-Fi survey), Undo, Redo. A group button opens a flyout; the last used tool of a group is remembered. The Plan menu (a kebab at the top of the rail) holds Building and levels, Surroundings, Sunlight, Trace, Sync, Templates, Export, Import, Reset. The inspector is a right panel (desktop, Pi) or a bottom sheet at half detent (phone) that never covers the selection. *Fixes:* N1, N7.

**Furniture mode.** Same rail (Select, Catalog, Paint, Duplicate, Rotate, Lock, Delete, Pick through as a Select group). The catalog is a left panel (desktop, Pi) or a sheet with a camera inset (phone) that keeps at least 45 percent of the height for the scene; search is first and focused; chips for Browse, Favourites, Recent, My pieces; every drag has a tap alternative ("Place"). *Fixes:* N7, phone catalog.

**Link mode.** The entity browser stays; a progress chip "28 of 53 devices unmapped" replaces the "ALL DEVICES MAPPED" text and opens the Twin sync tab; the room rows keep Map and Focus. *Fixes:* clarity only.

**Tools sheet and launcher.** Search at the top (same index as the palette), Pinned, then Home (Climate, Energy, Statistics, Media, TV, Calendar, Notifications), Control (Scenes, Entities, Routines, Advisor), Insight (Home health, Twin health, Maintenance, Who is where), Explore (Walk, Sunlight, Night sky, Map), Manage (Plans, Mobile dashboards, Data and backups, Share, Graphics, Display, Homes, Shortcuts). Long press or a star pins. On desktop it is a popover above the bar; on touch a full-height sheet. About 1,050 px tall on the phone (1.6 screens) against 2,929 today. *Fixes:* N1, N5, N6.

**Settings (Manage group).** Display (theme, interface size, layout, screensaver, full screen, keep screen on), Graphics, Data and backups, Plans, Homes in one list with the same row style; theme choice is a segmented preview row. *Fixes:* N5.

**Room view.** Entering a room swings the camera (existing) and opens the room sheet: Devices grouped (Lights, Switches, Media, Sensors) with switches, a header with the room name, previous and next room, Walk, Whole home. *Fixes:* N8.

**Device card, climate, media, camera.** Keep the existing cards; apply the type and spacing scale and `--hit`; they open as panels or sheets under the one-panel rule.

**Walkthrough.** HUD already clean; add the 44 px targets on touch (look pad), the Esc and back gesture rule, and a visible Exit at all sizes.

**Command palette.** Opens centred on desktop and full screen on phone; input focused; the empty state shows Recent (last five commands), Suggested (Scenes, Layers, Theme, Graphics) and Rooms; results grouped Actions, Rooms, Devices, Settings; Esc, Enter, Shift+Enter hints on pointer only; "Open Display settings" footer link is replaced by the Display row itself. *Fixes:* palette empty state.

**First run and empty states.** A four step checklist card in the Notices tray until done: Link Home Assistant, Map areas to rooms, Sync devices, Add your first device (or import a plan). Each step opens the right panel. No tour. The starter plan opens in Live whole home, not inside a room. *Fixes:* A4.

**Loading and error states.** A skeleton for the Rooms rail, the glance strip and the Tools sheet (first paint within 100 ms of the HTML; brand mark and a quiet pulse, none on Eco); every empty or error panel gets a plain sentence, what still works and a Retry; raw errors go under "Details" (A2, A3).

**Guest view, mobile dashboards.** Guest: apply the tokens only. Mobile dashboards: see phase 8; mark separate (the owner may drop them).

## 7. Interaction patterns

- **Sheets and panels.** One per edge; opening a new one replaces the old (a short cross fade `--dur-2`); Esc, scrim tap, swipe down (portrait) or right (landscape), the browser back gesture close; focus moves in and returns to the opener. Panels expose `role="dialog"` and a label.
- **Toasts and undo.** A toast is a Notice of priority info, 4 s, with an inline Undo for anything the app can undo (delete, move, link, scene change). The existing Undo and Redo keep their place in the rail.
- **Toggles.** Optimistic: the marker, the count and the row update at once; on failure they roll back with a Notice "Could not reach Home Assistant. Tried 1 light." (not measured in the audit: writes were blocked; this is a requirement for phase 4).
- **Drag.** Every drag has a tap or button alternative (WCAG 2.5.7); drag handles are at least 44 px.
- **Long press.** On touch it is the hover: tooltip text, pin a tool, device card.
- **Hit areas.** Scene markers are 32 px visually, 44 px in hit area on touch.
- **Motion.** Enter `--dur-2` ease-out, leave `--dur-1` ease-in, sheets `--dur-3`; all zero under Eco, reduced motion and the screensaver.

## 8. Accessibility requirements

WCAG 2.2 AA is the bar; the list is what each phase must keep true.

1. Target size: 44 px for every touch control (2.5.8 asks 24 px; the plan sets 44), including notice buttons and rail rows.
2. Contrast: 4.5:1 for text and 3:1 for icons and borders on every theme; text over the picture only on `--scene-text-bg` (new pair in the contrast test).
3. Focus visible at 2 px on every theme and not hidden by a notice or sheet (2.4.11); tab order follows the screen: skip link to the mode bar and to the scene, glance, rail, mode bar, then markers (markers `tabindex="-1"` when off screen).
4. Landmarks: `main` around the scene, `nav` for the mode bar, `region` for the glance strip, `complementary` for panels; panels and sheets `role="dialog"` with an accessible name; `aria-modal` only for modal sheets.
5. Live regions: critical notices `role="alert"`, the rest `role="status"` (polite), never both for one event.
6. Keyboard: every action reachable; Esc closes the topmost; arrow keys move in the tool rail and the Tools grid; the existing hotkeys in `src/app/_shell/use-hotkeys.ts` stay.
7. No hover-only information; tooltips are never the only label.
8. Motion: honour `prefers-reduced-motion`; no auto-playing loops outside the scene.
9. Status never by colour alone: dot plus text plus the existing colour-blind palettes.
10. Orientation and text spacing: layouts do not lock orientation; 200 percent text does not clip (the UI size setting covers it).

## 9. Migration plan (phases)

Each phase ships alone, behind no flag unless stated, keeps saved data and the quality tiers, and ends with `npm run check`. Ownership is by folder so the lead can hand phases to separate agents; two phases never edit the same file at once. The count of agents is the lead's call.

| # | Phase | Delivers | Touches | Acceptance |
|---|---|---|---|---|
| 0 | **Foundations** | `design-tokens.css`, the new tokens in the contrast test, the CSS ratchet, Notice and Banner primitives, an icon-only audit list | new `design-tokens.css` and `check-css.mjs` (bare names), `src/app/theme-tokens.css` (read only), `test/app/theme-tokens.test.ts`, `src/core/components/ui/*` | tokens present on all six themes; contrast test passes with `--scene-text-bg`; ratchet baseline committed; no visual change |
| 1 | **Fixes** (no redesign) | Esc closes the topmost everywhere; one panel per edge on `regular`; one alert surface; phone strip fits 390; rail on a backing; raw error text and missing Retry fixed; palette empty state; skip link, landmarks, dialog roles, off-screen markers out of the tab order | `src/app/_shell/use-dashboard-effects.ts`, `src/app/_shell/one-panel.utils.ts`, `src/app/_shell/compact-strip.tsx`, `src/features/alerts/presentation/use-alert-notices.tsx`, `src/features/alerts/presentation/inbox-chip.tsx`, `src/features/plans/presentation/room-rail.tsx`, `src/features/time-machine/presentation/events-tab.tsx`, `src/features/commands/presentation/command-palette.tsx`, `src/app/layout.tsx` (shared with the load work: coordinate) | Esc 17 of 17; at 390 px the Menu (or its replacement) is inside the viewport; one alert surface, 118 px to 56 px at 800x480; zero Tab stops off screen before the mode bar; probes of the audit appendix re-run |
| 2 | **Mode bar and Tools** | **Built.** one mode bar for all layouts, Tools launcher and sheet, pins, `tools.registry.ts` fed by each feature, palette shares the registry, Display and Appearance reachable | `src/app/_shell/mode-bar.tsx`, `src/app/_shell/tools-sheet.tsx`, `src/app/_shell/tools.registry.ts`, `src/features/tools`, `src/core/components/ui/chrome-ui.store.ts`, `src/app/_shell/command-providers.registry.ts`, `src/app/_shell/lazy-panels.tsx` | desktop Live mode bar at most 13 elements (27 today), Plan at most 14 (37); phone Tools sheet at most 1,100 px tall (2,929); every previous tool reachable in at most 2 taps; hotkeys unchanged; kiosk hides the developer rows as before |
| 3 | **Layers and time** | the Layers pill and sheet (Overlay, Time, Events), legends, options disclosure; removal of the Layer and Show segmented controls and of the three History doors | `src/app/_shell/layers-pill.tsx`, `src/app/_shell/layers-sheet.tsx`, `src/app/_shell/layers-overlay-tab.tsx`, `src/features/live/application/use-layer-choice.ts`, `src/features/live/presentation/heat-legend-body.tsx`, `src/features/time-machine/presentation/overlay-legend.tsx`, `src/features/time-machine/presentation/overlay-options.tsx`, `src/features/time-machine/presentation/events-tab.tsx`, `src/features/replay/presentation/time-tab.tsx`, `src/app/_shell/overlay-layers.registry.ts`, `src/features/thermal`, `src/features/occupancy`, `src/features/utilities-layers`, `src/features/replay` presentation | one place for layers; Live bottom centre has no stack; the new sheet is lazy and a layer that is off must cost no more at idle than today (check with the runtime benchmark of the performance work); replay tasks at 3 taps |
| 4 | **Notices** | the tray, priority rules, the first run checklist, optimistic toggle feedback | `src/features/alerts/presentation`, `src/features/anomaly/presentation/use-health-notice.ts`, `src/features/twin-sync/presentation/use-twin-notice.ts`, `src/features/advisor/presentation/advisor-today.tsx`, `src/features/offline/presentation/use-update-notice.ts`, `src/features/scenes/presentation/scene-toast.tsx`, `src/core/components/ui/use-graphics-notice.ts`, `src/features/plans/presentation/use-plan-notices.ts`, `src/features/plans/presentation/sync-status.tsx`, `src/app/_shell/dashboard.tsx` (the `hud-top` slot only) | no notice shown twice; at most one expanded row; Pi alert at most 56 px; every notice has an inline action or none |
| 5 | **Edit modes** | tool rail with groups, Plan menu, inspector placement, catalog panel and sheet with camera inset, Link progress chip | `src/features/plan-editor/presentation`, `src/app/_shell/tool-rail.tsx` (replaces edit-strip.tsx), `src/app/_shell/inspector.tsx`, the edit groups of the Tools sheet (`src/app/_shell/tools-grid.tsx`), `src/features/catalog` presentation, `src/features/devices/presentation/entity-browser.tsx` | Pi Furniture scene height at least 390 px (324); Plan tools 6 buttons plus menu (15 plus 9); every drag has a tap alternative |
| 6 | **Glance, rooms, compact polish** | the glance strip and Scene popover, rooms rail (tap = enter), sheet detents, camera inset | `src/app/_shell/glance-strip.tsx`, `src/app/_shell/glance-strip.css`, `src/app/_shell/compact-strip.tsx`, `src/app/_shell/live-bar.tsx`, `src/app/_shell/compass-hud.tsx`, `src/features/plans/presentation/room-rail.tsx`, `src/core/components/ui/sheet.tsx`, `src/core/components/ui/compact-chrome.css`, and the scene camera framing in `src/features/scene3d` (owned by the runtime performance work: coordinate) | HUD coverage at most 22 percent at 1366x768 and 390x844 and 28 at 800x480 (36.5, 29.1, 43.4); room entered in one tap; no text under 11 px |
| 7 | **Settings, empty, loading, error** | **Built.** Settings list, skeletons, error and empty state components applied to every panel, plain-language copy pass | `src/app/_shell/settings-panel.tsx` (the Display, Graphics and Data panels became its sections: `settings-basics.tsx`, `graphics-settings.tsx`, `data-settings.tsx`, `settings-screen.tsx`, `settings-connection.tsx`), `src/features/plans/presentation`, panel bodies of each feature | every panel has an empty and an error state with Retry; first paint shows a skeleton within 100 ms (Chrome trace); no raw runtime strings in the UI |
| 8 | **Mobile dashboards (optional)** | tokens only: radius, type scale, accent follows the theme; the configurator page gets the standard header | `src/features/mobile/presentation` | judged separately; skipped if the owner drops the dashboards |

Phases 0 and 1 can start immediately and in parallel (disjoint files). 2 needs 0. 3, 4, 5 and 6 need 2 and are independent of each other except for the shared `dashboard.tsx` slots. 7 follows. A release can stop after any phase.

## 10. Risks, and what to measure

| Risk | Mitigation |
|---|---|
| Experts lose speed (tools one tap deeper) | pins, search, palette and all hotkeys kept; track the 20 task counts (audit table) before and after |
| Owner muscle memory on the dock | the four mode names and positions stay; the first release keeps a "Classic dock" display setting for one version (decision, section 11) |
| Kiosk regressions (screensaver, wake lock, Eco) | the wall display and screensaver code are not touched; run the Pi viewport in every phase |
| Visual regressions across 6 themes and 5 viewports | repeat the audit shot matrix per phase (the probes in the audit appendix, 5 viewports, Neon and Daylight, High contrast on Live) and review diffs |
| Shared files (`dashboard.tsx`, `layout.tsx`, the scene camera) | one owner per phase; shared edits are small and additive; coordinate with the load and runtime work |
| 3D cost of insets and the Layers sheet | camera inset is a frame change, no new geometry; Layers sheet code is lazy; check commits and draw calls with the runtime benchmark |
| Scope creep into a rewrite | each phase has acceptance numbers; the lead may stop after any phase |

**Metrics, with today's value and the target.** Measured with the audit probes unless noted.

| Metric | Today | Target |
|---|---|---|
| Controls in the default Live view, 1366x768 | 118 | at most 60 |
| Mode bar elements, desktop Live / Plan | 27 / 37 | at most 13 / 14 |
| HUD surface coverage, 1366x768 / 800x480 / 390x844 | 36.5 / 43.4 / 29.1 percent | at most 22 / 28 / 22 |
| Text elements under 11 px, 1366x768 | 96 of 148 | 0 |
| Touch controls under 44 px (coarse, excluding scene markers) | about 60 percent | 0 |
| Dock panels closed by Esc | 3 of 17 | all |
| Tab stops before the mode bar | more than 80 | at most 5 |
| Phone Tools or menu height | 2,929 px | at most 1,100 px |
| Pi Furniture scene height | 324 px | at least 390 px |
| Alert height at 800x480 | about 118 px | at most 56 px |
| Task taps (20 tasks) | audit table | proposed column |
| CLS, FCP | CLS 0, FCP 656 ms warm | CLS 0, not worse; skeleton visible in 100 ms |
| CSS ratchet counts (numeric font-size, radius, z-index, hex) | 373 / 22 values / 96 / 81 | down by a third after phase 4, by two thirds after phase 7 |

**Task times.** Tap counts are deterministic; for time and errors run five tasks (toggle a light, replay yesterday, change quality, change theme, turn on the Heat layer) with the owner and two other people on the Pi and the phone, before and after phases 2 and 3. Three or four users find the large problems only; they will not give statistics.

## 11. Decisions for the owner

1. Direction A (recommended), B or C? Everything above assumes A.
2. Rename the mode "HA" to **Link**? ("HA" is jargon for newcomers; "Link" says what the mode does.)
3. Keep a "Classic dock" setting for one version, or cut over cleanly (the repo rule is a clean cutover; the setting costs a little code and one more state to test).
4. Default pins per screen: proposed Scenes, Climate, Energy (phone, Pi) and Scenes, Climate, Energy, Statistics (desktop).
5. Is a 1280x800 touch panel a target (it would use the regular layout with touch)? The plan assumes the density token switches on `(pointer: coarse)` so it works either way.
6. Do the mobile dashboards stay? It decides phase 8 and finding D2.
7. House now card: open by default on wide desktops, or always on demand?

## 12. What this plan does not do

It does not change the 3D scene, the plan format, the catalog, Home Assistant I/O, the database or the performance budgets. It does not redesign the wall display slideshow, the Lovelace cards or the guest page beyond tokens. It does not claim measured gains for anything that is not measured: the targets above are targets, set from the audit numbers, to be verified by re-running the probes after each phase.
