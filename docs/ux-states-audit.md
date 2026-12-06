# States audit: loading, empty and error in every panel

Part of phase 7 of [ux-redesign-plan.md](ux-redesign-plan.md) (finding A2 and A3 of [ux-audit.md](ux-audit.md)). Every panel body has three states besides its content: **loading** (a skeleton, never a blank or a "Loading..." line), **empty** (a plain sentence of cause and the one next action) and **error** (a plain sentence, what still works, and a Try again that really runs the request again; the raw runtime text only under a closed "Details"). Settings, the first-paint skeleton and the rest of phase 7 are in [settings.md](settings.md).

## How it is built

- `PanelState` (`src/core/components/ui/panel-state.tsx`) wraps a panel body: loading, then error, then empty, else the content. It uses `Skeleton`, `ErrorState` and `EmptyState` (phase 0). The error sentence is written by the panel or comes from `plainError` (`src/core/utils/plain-error.utils.ts`); the raw message goes only into Details.
- `PanelLoading` plus `lazyPanel` (`src/app/_shell/lazy-panels.tsx`): a lazily loaded panel shows its frame, its title and a skeleton in its own place while its code arrives, so a slow Pi never shows nothing.
- `BootSplash` (`src/app/_shell/boot-splash.tsx`): the first paint is part of the server HTML, a silhouette of the strip, the rooms rail and the mode bar round the brand mark. No script and no data, so it is on screen as soon as the HTML and the CSS are (no pulse on Eco or under reduced motion).
- The shared helper `useHaStatus` (`src/features/devices/application/use-ha-status.ts`) gives any panel that reads Home Assistant states its `loading`, `error` and `retry`.

Method: **before** is read from the code at HEAD `7adedd6` (what the panel did, not what it should do); **after** is the working tree. A state marked `n/a` cannot happen in that panel (nothing is fetched, or the data is a plan or store value that is always there) and the note says why. The Settings states, the boot splash and the Data error were also looked at in a browser; the other panels were checked by reading the code and by unit tests of the pure parts (plain error sentences, status helpers), not by driving each in a browser.

## Summary

Panels and panel bodies audited (a row is one panel or a family that shares one body): **100** in the feature groups plus **9** in the shell.

| State | Before: yes | Before: no | Before: n/a | After: yes | After: no | After: n/a |
|---|---|---|---|---|---|---|
| Loading | 41 | 23 | 36 | 64 | 0 | 36 |
| Empty | 55 | 6 | 39 | 61 | 0 | 39 |
| Error with Try again | 46 | 28 | 26 | 74 | 0 | 26 |

Feature groups only (the shell rows follow). "After: no" is 0 for every state: a state is either there or cannot happen.

## Shell and core

| Panel | File | Loading before | Loading after | Empty before | Empty after | Error before | Error after | Note |
|---|---|---|---|---|---|---|---|---|
| App shell first paint (boot splash) | `src/app/_shell/boot-splash.tsx` | no (a ring and a word) | yes (strip, rooms rail and mode bar shapes round the brand mark, in the server HTML) | n/a | n/a | n/a | n/a | Hidden in an embedded card; no pulse on Eco or under reduced motion |
| Settings list (all sections) | `src/app/_shell/settings-panel.tsx` | n/a (did not exist: Display, Graphics and Data were three panels) | yes (named skeleton while its code loads) | n/a | n/a | n/a | n/a | Appearance, Accessibility, Graphics, Wall display and Pi, Notifications, Home Assistant, Units: pure controls |
| Settings: Data and backups | `src/app/_shell/data-settings.tsx` | yes (a "Loading..." line) | yes (Skeleton) | n/a | n/a | yes (plain sentence, Try again) | yes (ErrorState, Try again re-runs the load) | Looked at in the browser with `/api/db/info` blocked, then retried |
| Settings: Home Assistant connection | `src/app/_shell/settings-connection.tsx` | n/a | n/a (store state) | n/a | n/a | n/a | yes (plain sentence from plainError, Try again) | Status dot plus words |
| Tools sheet | `src/app/_shell/tools-grid.tsx` | n/a | no (lazy chunk, no placeholder: see Deferred) | yes (a sentence) | yes (EmptyState "No tool matches ...") | n/a | n/a | Search with no match |
| Layers sheet | `src/app/_shell/lazy-panels.tsx` | no | yes (PanelLoading on the right edge) | n/a | n/a | n/a | n/a | Its Time and Events tabs have their own states (phases 3 and 1) |
| Every lazy panel (Building, Furniture catalog, Climate, Entities, New plan, Plans, TV, Surroundings, Statistics, Calendar, Sunlight, Trace, Scenes, Routines, Maintenance, Home health, Advisor, Twin health, Inspector, Layers) | `src/app/_shell/lazy-panels.tsx` | no (nothing drawn until the chunk arrived) | yes (`lazyPanel`: the panel frame with its title and a Skeleton, in the same place) | n/a | n/a | n/a | n/a | Cards (device, camera, curtain, washing machine), popovers and the palette keep a plain `dynamic()` |
| Notices tray, glance strip, mode bar, tool rail | `src/app/_shell/*` | n/a | n/a | n/a | n/a | n/a | n/a | Not panel bodies. The glance numbers show `--` until the first Home Assistant answer (the strip belongs to the glance work) |
| Command palette | `src/features/commands/presentation/command-palette.tsx` | n/a | n/a | yes (phase 1: recents, suggestions, "no match" line) | yes | n/a | n/a | Microphone failure is spoken to screen readers only (Deferred) |

## Devices, automation and alerts

Before > after where it changed; one value where it did not.

| Panel | File | Loading | Empty | Error | What was added |
|---|---|---|---|---|---|
| Entities browser (list + areas note) | `devices/presentation/entity-browser.tsx, entity-browser-rows.tsx` | no > yes | yes | no > yes | PanelState in the list (skeleton / ErrorState + Try again / No match + Clear search); areas note uses plainError + Try again |
| Media panel | `devices/presentation/media-panel.tsx, media-host.tsx` | no > yes | yes | no > yes | PanelState around the players; host shows PanelLoading while the code loads |
| Plex / TV card | `devices/presentation/plex-card.tsx` | no > yes | yes | no > yes | PanelState replaces the 'Waiting...' / 'No TV' lines; 'TV ON' now 'TV is on' |
| Camera card | `devices/presentation/camera-card.tsx` | yes | n/a | yes | empty n/a (a camera always shows picture or error); text lines became Skeleton + ErrorState with a real Try again (new optional attempt arg on useSnapshot restarts polling) |
| Device card | `devices/presentation/device-card.tsx` | no > yes | yes | no > yes | PanelState around the body; command errors are now plain (runService) |
| Room devices sheet | `devices/presentation/room-devices.tsx` | no > yes | yes | no > yes | PanelState; empty now has the Open Link mode action |
| Entity picker (desktop + compact + full list) | `devices/presentation/entity-picker.tsx, entity-picker-full.tsx` | yes | yes | yes | audited, already had all three; added Try again to the unreachable note and plain wording |
| Everything (export/import) section | `devices/presentation/everything-section.tsx` | n/a | n/a | yes | action section, not a list; error text is ApiError (server-written) or a constant; unchanged |
| Link groups, mini player, laundry chip, sensor-fx, item-extras | `devices/presentation/*` | n/a | n/a | n/a | not panel bodies (chips, controls, 3D effects); mini-player error text is now plain via runService |
| Climate panel | `appliances/presentation/climate-panel.tsx` | no > yes | yes | no > yes | PanelState replaces the Waiting/No thermostat line; dial text sentence case |
| Wash card | `appliances/presentation/wash-card.tsx` | no > yes | yes | no > yes | PanelState in the not-reported branch; 'Force end' now 'End cycle' |
| Curtain card | `appliances/presentation/curtain-card.tsx` | no > yes | no > yes | no > yes | PanelState around layers; empty = no cover linked |
| Pressure card (inside device card) | `appliances/presentation/pressure-card.tsx` | no > yes | no > yes | yes | history gets skeleton, empty text, error with working Try again (refetch) |
| Pressure/Wash link groups, barometer, settings row | `appliances/presentation/*` | n/a | n/a | n/a | optional shortcut lists render nothing when empty; settings row is pure controls (names and disp-* classes untouched) |
| Scenes panel | `scenes/presentation/scenes-panel.tsx` | n/a | yes | n/a | scenes are local plan data, cannot load or fail; empty (templates) already there; run failures go through the toast, now plain |
| Scene editor | `scenes/presentation/scene-editor.tsx` | no > yes | yes | no > yes | device list gets PanelState (empty has Open Link mode); Delete became Remove |
| Scene toast | `scenes/presentation/scene-toast.tsx` | n/a | n/a | yes | transient toast; per-device and whole-run problems now plain (store) |
| Routines panel | `routines/presentation/routines-panel.tsx` | no > yes | yes | no > yes | PanelState: skeleton on first scan, error with Try again (re-scan), empty with Scan again; text was plain only |
| Routine card | `routines/presentation/routine-card.tsx` | n/a | n/a | yes | create error was raw errorMessage; now plainError. Yes, add it wording |
| Automations sheet (builder tab + Doshy automations list) | `automations/presentation/automation-sheet.sheet.tsx, automation-host.tsx` | yes | yes | yes | raw error text replaced by PanelState (skeleton, plain error + Try again with Details), empty with Make a new one; host shows PanelLoading while code loads |
| Automation builder + seeded builder | `automations/presentation/automation-builder.tsx, seeded-automation-builder.tsx` | n/a | n/a | yes | create error was raw; now plainError; Create became Add |
| Inbox: notifications tab | `alerts/presentation/notifications-panel.tsx` | no > yes | yes | yes | PanelState (skeleton, error with Try again, EmptyState); stale-list note got Try again; dismiss error now plain (store) |
| Inbox: updates tab | `alerts/presentation/updates-panel.tsx` | yes | yes | no > yes | text line became skeleton; error with Try again added; empty is an EmptyState |
| Inbox shell, alert settings row | `alerts/presentation/inbox-panel.tsx, alert-settings.tsx` | n/a | n/a | n/a | tab frame and pure controls; copy already plain |
| People sheet | `presence/presentation/people.sheet.tsx` | no > yes | yes | no > yes | PanelState on the people list; jargon copy (sensor.anna_room, Advanced) simplified |
| Occupancy sheet (who is where) | `occupancy/presentation/occupancy.sheet.tsx` | no > yes | yes | no > yes | PanelState on the occupant list; sensor-options copy now says Link mode |
| Arrival and leaving sheet | `arrival/presentation/arrival-sheet.sheet.tsx, arrival-host.tsx` | no > yes | yes | yes | Who list gets PanelState; notification-target load error no longer raw and has Try again (loader split into own effect); create error plain; host PanelLoading; choreography became sequence, Delete became Remove |
| Standing desk height options | `standing-desk/presentation/desk-options.tsx` | n/a | n/a | no > yes | pure controls; desk command failures were dropped silently, now shown as a plain alert |
| Assist (command palette section) | `assist/presentation/command-assist.tsx` | yes | n/a | yes | raw e.message replaced by plainError; the ask button reads Try again after a failure |
| Twin panel: Health tab | `twin-sync/presentation/twin-health-tab.tsx` | yes | yes | yes | raw error text replaced with PanelState (skeleton, plain error + Try again + Details) |
| Twin panel: Sync tab | `twin-sync/presentation/twin-sync-tab.tsx` | yes | yes | yes | same as Health tab |
| Home health panel | `anomaly/presentation/home-health-panel.tsx` | no > yes | yes | yes | audited: error had plainError but no Retry and loading was a text line; PanelState adds skeleton, Try again, All normal EmptyState; stale-result note kept |
| Advisor panel | `advisor/presentation/advisor-panel.tsx` | no > yes | yes | yes | audited: skeleton, Try again, Not set up yet empty with action added; save error was raw errorMessage, now plain |
| Advisor today (wall slide) | `advisor/presentation/advisor-today.tsx` | no > yes | yes | no > yes | PanelState with Try again |
| Maintenance panel (+ task lists, editor) | `maintenance/presentation/maintenance-panel.tsx, maintenance-editor.tsx` | no > yes | yes | no > yes | automatic checks (from Home Assistant) get skeleton and error with Try again; user tasks are local; per-section empties kept; Delete became Remove; editor error is a domain constant |

## Live data, insight and environment

Before > after where it changed; one value where it did not.

| Panel | File | Loading | Empty | Error | What was added |
|---|---|---|---|---|---|
| Statistics panel | `live/presentation/stats-panel.tsx` | yes | yes | yes | Hand-rolled error block replaced by PanelState (plain text + Retry + Details); empty 'No devices yet'; 'Partial data ... (raw id)' line reworded; dead .st-error CSS removed |
| Stats sections (temp/humidity/power/lights/openings) | `live/presentation/stats/sections.tsx` | yes | yes | n/a | Errors shown by parent panel; already had skeleton and empty sentences |
| Energy panel | `energy/presentation/energy-panel.tsx` | n/a | yes | n/a | Store-synchronous, nothing fetched; empty now an EmptyState via PanelState |
| Energy insights card (Today totals) | `energy/presentation/energy-insights.tsx` | no > yes | yes | no > yes | use-energy-day swallowed errors; new useEnergyDayState (loading/error/retry), useEnergyDay unchanged for mobile; Today block wrapped in PanelState |
| Energy sources setup | `energy/presentation/energy-sources.tsx` | n/a | n/a | n/a | Pure controls, no fetch |
| Calendar panel | `calendar/presentation/calendar-panel.tsx` | no > yes | yes | no > yes | 'Loading...' text became skeleton; all-sources-failed ErrorState with Retry (new calendar-status.utils); partial failures keep notes; store add() no longer returns raw message |
| Calendar card | `calendar/presentation/calendar-card.tsx` | n/a | yes | n/a | Card hides itself when nothing is coming or fetch failed (errors shown in the panel); no loading, hidden by design |
| Weather overlays | `weather/presentation/*` | n/a | n/a | n/a | 3D scene effects only, no panel body |
| Daylight panel (Sunlight in this room) | `daylight/presentation/daylight-panel.tsx` | yes | yes | n/a | Local compute with progress bar; no-rooms hint became EmptyState; nothing can fail |
| Tonight's sky chart | `sky/presentation/sky-chart.tsx` | yes | n/a | no > yes | ISS block via PanelState: skeleton, plain error + Try again (useIss gets an attempt param); host shows PanelLoading while chunk loads |
| Hours by day (thermal) | `thermal/presentation/hours-panel.tsx` | yes | yes | yes | Text lines became skeleton + ErrorState with real Retry (useHistorySeries now returns retry); empty as EmptyState |
| Why was it cold (thermal) | `thermal/presentation/why-panel.tsx` | yes | yes | yes | Same: skeleton, ErrorState + Retry (useWhyCold.retry), EmptyState |
| Overheating panel (thermal) | `thermal/presentation/overheat-panel.tsx` | yes | no > yes | yes | PanelState with Retry (new retryOverheat), empty 'No rooms to study' |
| Thermal layer controls (climate/leaks/overheat) + legends | `thermal/presentation/{climate,leaks,overheat}-controls.tsx` | yes | n/a | yes | Inline status notes now PanelState with Retry; legends are static (n/a) |
| Utility shut-off dialog | `utilities/presentation/utility-shutoff-dialog.tsx` | n/a | yes | yes | Raw {error} replaced by ErrorState (plainError sentence, 'valves may have moved', retry = confirm, raw in Details) |
| Pipes bar / layer | `utilities/presentation/utility-bar.tsx` | n/a | n/a | n/a | Pure editing controls; 'Delete pipe' became 'Remove pipe' |
| Network, Water, Circuits, Wi-Fi layer panels | `utilities-layers/presentation/{network,water,circuit,wifi}-panel.tsx` | n/a | yes | n/a | Store-synchronous; empty paragraphs became EmptyState (title + one next step); 'piece' wording fixed |
| Events tab (time-machine) | `time-machine/presentation/events-tab.tsx` | no > yes | yes | yes | Loading text became skeleton; plainError got a fallback |
| Overlay options + legend | `time-machine/presentation/overlay-{options,legend}.tsx` | n/a | n/a | n/a | Pure controls / static key |
| History timeline bar (replay) | `replay/presentation/timeline.tsx` | yes | yes | yes | Store error was raw 'Could not load the history: <message>'; store now keeps plain error + errorDetail, bar uses PanelState with Retry and Details; 'REPLAY' tag now 'Replay' |
| Time tab (replay) | `replay/presentation/time-tab.tsx` | n/a | n/a | n/a | Pure controls; its one message is a constant |
| Map screen side lists (zones/people) | `map/presentation/{map-side,map.screen}.tsx` | yes | yes | yes | 'Loading...' text became skeleton, zones empty state, load error as ErrorState + Try again, tile-failure banner got Try again; store texts via typed MapClientError |
| Map zone / person editors | `map/presentation/map-{zone,person}-editor.tsx` | n/a | n/a | yes | Forms; failures go through the store notice (now plain); Delete became Remove |
| Ambient (vacuum note, critters) | `ambient/presentation/*` | n/a | n/a | n/a | 3D scene effects and one device-card note; no panel body |
| Snapshot page (Share > picture) | `snapshots/presentation/snapshot-page.tsx` | n/a | yes | yes | Raw e.message replaced by typed SnapshotError; failure is an ErrorState with Try again; no-3D-view is an EmptyState |
| Video page (Share > video) | `snapshots/presentation/video-page.tsx` | n/a | yes | yes | Two warning paragraphs became EmptyState; failures reported by snapshot-progress |
| Snapshot progress bar | `snapshots/presentation/snapshot-progress.tsx` | yes | n/a | yes | Progress bar; failure message now only from SnapshotError text; no retry button (record again from Share) |
| Share sheet + pack list | `sharing/presentation/{share-sheet.sheet,share-packs,share-pack-list}.tsx` | n/a | yes | n/a | Menu and local list, nothing fetched |
| Share pack export | `sharing/presentation/share-pack-export.tsx` | n/a | yes | yes | Raw text removed, ErrorState + Try again + Details; empty as EmptyState |
| Share pack import | `sharing/presentation/share-pack-import.tsx` | yes | yes | yes | Both raw errors replaced by ErrorState (Choose another file / Try again, Details); pack-apply now rethrows the original |
| Guest links (owner) | `guests/presentation/guest-links.tsx` | yes | yes | no > yes | List failure left 'Loading...' forever; now PanelState with Retry (hook exposes listError/reload); raw Error.message no longer shown |
| Guest viewer + PIN | `guests/presentation/guest-{viewer,pin}.tsx` | yes | n/a | yes | Opening text became skeleton; problem card already had Try again |
| Homes manager / home row / form / pick | `homes/presentation/*` | yes | no > yes | yes | Skeleton, ErrorState + Try again, 'No other home yet' hint; raw Error.message only via HomesError; Delete became Remove |
| Clear offline cache row | `offline/presentation/clear-offline-cache.tsx` | no > yes | n/a | no > yes | Busy label added; failure now an ErrorState with Try again (rejection was ignored); disp-sec/disp-h kept |
| Update notice / connection notice | `offline/presentation/use-*-notice.ts` | n/a | n/a | yes | Audited, already plain with Try again |
| Device icons row | `mdi-icons/presentation/icon-settings.tsx` | n/a | n/a | n/a | Pure control; copy 'wears' reworded |
| Wall display settings row | `wall-display/presentation/wall-settings.tsx` | n/a | n/a | n/a | Pure control; classes kept; slide label 'Advisor Today' reworded |
| Command palette + Ask result | `commands/presentation/{command-palette,ask-result}.tsx` | n/a | yes | n/a | Local parsing; messages are constants from command-parse; mic failure is sr-only (see deferred) |
| Poly Haven browser (models/materials/HDRI dialogs) | `polyhaven/presentation/poly-haven-browser.tsx` | yes | yes | yes | Skeleton, EmptyState, ErrorState + Try again; raw errors only in Details via new phProblem; pick errors plain too |
| HDRI picker (Lighting) | `polyhaven/presentation/hdri-picker.tsx` | yes | yes | yes | Failed load was raw message; now ErrorState with real Try again (lighting store retry/tries) and Details |
| Car finder (search / import) | `cars/presentation/car-finder-search.tsx` | yes | yes | yes | Skeleton, EmptyState, ErrorState + Try again that re-runs the failed search or import; raw import message moved to FinderError.detail |
| Car auto status / tools / credits / plate fit / paint / real model | `cars/presentation/*` | yes | yes | yes | AutoStatus already had progress, plain failure and Try again (audited); credits empty now EmptyState; other cars panels are pure controls |

## Plans, editing and catalog

Before > after where it changed; one value where it did not.

| Panel | File | Loading | Empty | Error | What was added |
|---|---|---|---|---|---|
| Plan manager (plans list, cards) | `plans/presentation/plan-manager.tsx` | yes | n/a | no > yes | List now in PanelState: skeleton, ErrorState with Try again (reloadPlans) when the list fails to load; raw e.message removed (planErrorText); Dismiss -> Close. Empty n/a: at least one plan always. |
| Plan forms (new/edit) | `plans/presentation/plan-form.form.tsx` | yes | n/a | yes | Two raw e.message replaced by planErrorText; inline problem line stays (resubmit = retry). |
| Plan picker/switcher | `plans/presentation/plan-picker.tsx` | yes | n/a | yes | Audited, already has loading note and Try again; unchanged. |
| New plan templates | `plans/presentation/new-plan-panel.tsx` | n/a | n/a | n/a | Static templates, nothing fetched. |
| Sync status and notices | `plans/presentation/sync-status.tsx, use-sync-notices.tsx` | yes | n/a | yes | Audited: Saving/Saved light, plain notices; message is ApiError text. Unchanged. |
| Room rail | `plans/presentation/room-rail.tsx` | yes | no > yes | n/a | Added 'No rooms yet' sentence; OCCUPIED/EMPTY tooltip to sentence case. Error n/a: store reads only. |
| Room link | `plan-editor/presentation/room-link.tsx` | yes | no > yes | yes | HA areas group in PanelState: skeleton, no-areas empty, plain error with Try again (replaces 'Retry areas'; old 'Loading areas' showed forever when empty). |
| Item link / Opening link / Link inspector | `plan-editor/presentation/item-link.tsx, link-inspector.tsx` | yes | yes | yes | States come from EntityPicker (Devices group owns it). Removed device_tracker jargon. |
| Flow panel (Connect energy) | `plan-editor/presentation/edit/flow-panel.tsx` | yes | yes | yes | Reads HA via PowerPicker/EntityPicker states; panel itself pure. Unchanged. |
| MDI icon picker | `plan-editor/presentation/mdi-picker.tsx` | yes | yes | no > yes | Raw e.message -> MdiError text or plain fallback; ErrorState with Try again re-runs search; removed DOSHY_EXTERNAL_DATA=0 from copy. |
| Room items list | `plan-editor/presentation/room-items.tsx` | n/a | yes | n/a | Empty text rewritten with cause + next step. Sync store data. |
| Curtain automation | `plan-editor/presentation/curtain-automation.tsx` | n/a | n/a | n/a | Status optional; removed HOUSEY_AUTOMATION=off from copy. |
| Building, plan inspector, furniture inspector, opening fields, paint, pillar, void panels | `plan-editor/presentation/*-panel.tsx, *-inspector.tsx, opening-fields.tsx` | n/a | n/a | n/a | Pure controls on a synchronous store; only Delete -> Remove copy. |
| Catalog drawer (Furniture) | `catalog/presentation/catalog-drawer.tsx` | n/a | yes | no > yes | Import-pieces failure now plain sentence via piecesFileProblem (was raw parser text). Search/filter empty text already present. |
| Model import dialog | `catalog/presentation/model-import.tsx, application/use-model-source.ts` | yes | n/a | no > yes | Raw errorMessage(e) from parseModel/store replaced by constants/keepProblem; added missing catch when a stored model cannot be loaded (was spinning). |
| Site panel Status | `site/presentation/site-panel.tsx` | yes | n/a | no > yes | PanelState skeleton + ErrorState with Try again (refresh); Refresh data button kept. |
| City block | `site/presentation/site-city-block.tsx` | yes | n/a | yes | Error is now ErrorState; import form raw e.message -> cityReason(e). |
| Floor photo maker | `floor-photo/presentation/floor-photo-maker.tsx` | yes | n/a | no > yes | Raw err.message -> pictureProblemText; texture build failure (was silent forever-loading) now ErrorState with Try again. |
| Floor import (file block, review) | `floor-import/presentation/import-file-block.tsx` | yes | n/a | yes | Audited: plain service sentences, Choose a file button is the retry. Unchanged. |
| Trace panel (picture, walls, edge snap) | `trace/presentation/trace-pick.tsx, trace-walls.tsx, trace-edge-snap.tsx` | yes | yes | no > yes | i.message judged plain (constants and ApiError text). Added picture-did-not-load ErrorState with retry, detect failure ErrorState (and catch for a throwing detect), edge-snap Try again. |
| Garden ground / lines panels | `garden/presentation/ground-panel.tsx, lines-panel.tsx` | n/a | yes | n/a | Pure tool controls; copy only. |
| Measure, walkthrough HUD/help, vegetation, tools | `measure/, walkthrough/presentation, vegetation/presentation, tools/` | n/a | n/a | n/a | Canvas overlays/HUD, no panel bodies, no fetching; tools has no presentation. |
| 3D graphics lost card | `scene3d/presentation/gl-status.tsx` | n/a | n/a | yes | Audited: plain title/text with Try again already. Unchanged. |

## Raw runtime strings

Rule: a message reaches the screen only if it is written for people in our own code (a constant, or a typed error such as `ApiError`, `HomesError`, `PhRequestError`, `MapError` whose text was read and is a plain sentence) or went through `plainError(raw, fallback)`. The raw text may appear only under a closed Details disclosure. Checked by grepping the presentation code for `error.message`, `e.message`, `err.message`, `.message`, `String(e)`, `errorMessage(` and `instanceof Error ? ...message`; what the grep still lists after the pass is code that shows an authored sentence (the groups list those below).

### Devices, automation and alerts

| File | Before | After |
|---|---|---|
| `devices/application/device-actions.service.ts` | runService returned errorMessage(e) (shown by device, plex, climate, curtain, wash, media, mini-player, mobile) | plainError(errorMessage(e), 'Home Assistant could not do that.') |
| `devices/presentation/entity-browser-rows.tsx` | `Areas unavailable: ${error}` | plain sentence + plainError(error), Try again |
| `scenes/application/scenes-run.store.ts` | per-device r.error and whole-run errorMessage(e) shown in toast | plainError(r.error, 'no answer') and plainError(..., 'Home Assistant did not answer.') |
| `routines/presentation/routine-card.tsx` | setError(errorMessage(e)) | plainError(..., 'Home Assistant could not save the automation. Try again.') |
| `automations/presentation/automation-sheet.sheet.tsx` | {error} / {problem} raw text | PanelState with plainError text and raw only in Details; problem via plainError |
| `automations/presentation/automation-builder.tsx + seeded-automation-builder.tsx` | setError(errorMessage(e)) | plainError(..., 'Home Assistant could not save the automation. Try again.') |
| `alerts/application/inbox.store.ts` | Could not dismiss it: ${errorMessage(...)} | Could not dismiss it. + plainError(..., 'Home Assistant did not accept it.') |
| `arrival/presentation/arrival-sheet.sheet.tsx` | Notification targets could not be loaded: {loadError}; setError(errorMessage(e)) | plainError for both, Try again on the first |
| `assist/application/use-assist-conversation.ts` | e.message shown as problem (twice) | plainError(e.message, fallback) |
| `twin-sync/presentation/twin-health-tab.tsx + twin-sync-tab.tsx` | {error ?? ...} raw | PanelState with plainError text, raw in Details |
| `advisor/presentation/advisor-panel.tsx` | setMsg(errorMessage(e)) | plainError(..., 'Could not save. Try again.') |

### Live data, insight and environment

| File | Before | After |
|---|---|---|
| `calendar/application/calendar.store.ts` | add() returned errorMessage(e) | CalendarRefusal text, else plainError(raw, fallback) |
| `live/presentation/stats-panel.tsx` | 'Partial data: N history request(s) failed ({raw})' | plain sentence, no raw text |
| `energy/application/use-energy-day.ts` | empty catch, panel blank | exposes error/loading/retry; raw only in Details |
| `utilities/presentation/utility-shutoff-dialog.tsx` | {error} (errorMessage(cause)) | ErrorState text=plainError, raw in Details |
| `replay/application/replay.store.ts + presentation/timeline.tsx` | error 'Could not load the history: ' + raw message rendered | plain error + errorDetail (Details); tests updated |
| `map/application/map.store.ts (+ data/map.http.repository.ts, domain/map.errors.ts)` | notice text with errorMessage(e), loadError raw | typed MapClientError via clientMessage(e, fallback); tests/fake updated |
| `snapshots (page + turntable-record.service)` | e instanceof Error ? e.message | typed SnapshotError via snapshotMessage(e, fallback) |
| `sharing/share-pack-import.tsx, share-pack-export.tsx, pack-apply.service.ts` | 'could not be read/saved: {raw}', 'Nothing was added: {raw}' | plain sentence, raw in Details; test updated |
| `guests/application/use-guest-links.ts` | any Error.message shown | ApiError text else plainError(raw, fallback) |
| `homes (home-row, home.form, homes.store)` | e instanceof Error ? e.message | only HomesError text, else a constant |
| `polyhaven (poly-haven-browser, hdri-env, hdri-picker, material-apply.utils)` | errorMessage(e) rendered | phProblem: PhRequestError text or fallback, raw in Details only |
| `cars/application/use-car-finder.ts` | FinderError('invalid_model', e.message) | fixed sentence, raw in FinderError.detail (Details) |
| `thermal controls/panels, time-machine events-tab` | plainError(raw) with default fallback | plainError(raw, specific plain fallback); raw also in Details |

### Plans, editing and catalog

| File | Before | After |
|---|---|---|
| `plans/presentation/plan-manager.tsx` | say(e instanceof Error ? e.message : ...) | say(planErrorText(e)) (ApiError/NetError/PlanMessage text only) |
| `plans/presentation/plan-form.form.tsx (x2)` | e instanceof Error ? e.message : ... | planErrorText(e) |
| `floor-photo/presentation/floor-photo-maker.tsx` | err instanceof Error ? err.message | pictureProblemText(err) (hides DOMException/TypeError/RangeError) |
| `site/presentation/site-city-block.tsx` | e instanceof Error ? e.message | cityReason(e) |
| `plan-editor/presentation/mdi-picker.tsx` | e instanceof Error ? e.message | MdiError text else plain fallback; ErrorState with retry |
| `catalog/presentation/catalog-drawer.tsx` | `Could not import: ${errorMessage(e)}` | piecesFileProblem(e) (PiecesFileError / SyntaxError mapped) |
| `catalog/presentation/model-import.tsx` | `Could not keep the model: ${errorMessage(e)}` | keepProblem(e) (store's documented plain Errors) |
| `catalog/application/use-model-source.ts` | setErr(errorMessage(e)) from the glTF parser | MODEL_READ_PROBLEM constant |
| `plans/application/plan-file.service.ts` | lowercase 'this file has no custom pieces in it' Error | typed PiecesFileError with a sentence |
| `trace/presentation/trace-pick.tsx` | {i.message} (judged) | kept: messages are constants or ApiError text from trace-import.service |

Kept on purpose, because the source is an authored sentence (not a runtime string): `map.screen.tsx` `info.message` (the server tile route writes it), `guest-viewer.tsx` `screen.message` (a typed `GuestFail` from our own API), homes `lastError` and the probe text (core `ha-probe.utils` sentences), `data-settings` problems (`ApiError` text written by the server, or a constant), the plan sync status (the same).

## Copy pass

Terminology: **Link** (the mode that was "HA"; the saved value is still `ha`), **Plan**, **Furniture**, **Live**, and **Home Assistant** spelled out (the corner status now reads "Home Assistant online" and "connecting", not "HA linking"). Sentence case, one verb per action (Open, Close, Add, Remove, Save, Undo, Try again; "Delete" became "Remove" where the thing can be added again), no developer words in the UI (entity ids, environment variables, `device_tracker`, "payload"), no em or en dashes (`node scripts/arch/check-style.mjs` is clean).

### Devices, automation and alerts: about 45 strings across the 15 features

| File | Before | After |
|---|---|---|
| `entity-browser-rows.tsx` | Areas unavailable: <raw> / Retry | Rooms from Home Assistant could not load. <sentence> / Try again |
| `entity-browser.tsx` | No entities match. / Waiting for Home Assistant. | No match + Clear search / No devices yet |
| `plex-card.tsx` | TV ON / TV OFF / TV UNAVAILABLE | TV is on / TV is off / TV is unavailable |
| `device-card.tsx` | OPEN / ON | open / on |
| `climate-dial.tsx` | OFF / HEATING (uppercased) | Off / Heating |
| `climate-sections.tsx` | Rooms vs target, last 6 h | Rooms against the target, last 6 hours |
| `climate-panel.tsx` | HVAC mode | Heating and cooling mode |
| `wash-parts.tsx` | Force end / Force end the cycle | End cycle / End the cycle |
| `scene-editor.tsx` | Delete / Delete scene / You can undo it with Undo. | Remove / Remove scene / You can bring it back with Undo. |
| `automation-sheet.sheet.tsx` | Delete it / Delete | Remove it / Remove |
| `automation-builder.tsx, seeded-automation-builder.tsx, routine-card.tsx, arrival-sheet.sheet.tsx` | Creating... / Yes, create it / Create in Home Assistant | Adding... / Yes, add it / Add to Home Assistant |
| `routine-card.tsx` | Never suggest this | Do not suggest again |
| `routines-chip.tsx / routines-panel.tsx` | N routine ideas / the N ideas I hid | N routine suggestions / the N suggestions you hid |
| `arrival-sheet.sheet.tsx` | Saved choreographies / Delete saved choreography / Choreography kind | Saved sequences / Remove saved sequence / Kind of sequence |
| `arrival-sheet.sheet.tsx` | Stop preview / Back to editor | Stop preview and go back |
| `twin-health-tab.tsx` | Unusual behaviour: Home health / Snooze all 7 days | Open Home health / Snooze all for 7 days |
| `home-health-panel.tsx` | Anomaly alerts | Alerts for unusual readings |
| `home-health-panel.tsx` | Recorder needs 14 to 30 days for useful learned comparisons | Home Assistant needs 14 to 30 days of history for useful comparisons |
| `people.sheet.tsx` | Advanced: use a specific sensor / Fixed room / (for example sensor.anna_room) | More: pick a sensor / One room / sentence without the entity id |
| `sensor-options.tsx` | Link this sensor to a Home Assistant entity (Home Assistant view) | Link this sensor to a device in Link mode |
| `maintenance-panel.tsx` | Task deleted. Use Undo to restore it. / Delete / Automatic checks & battery threshold / Soon · next 14 days | Task removed. Use Undo to bring it back. / Remove / Automatic checks and battery level / Soon, in the next 14 days |
| `media-panel.tsx` | N unavailable | N not answering |
| `entity-picker.tsx` | Home Assistant unreachable. Entity list unavailable. / Linking Home Assistant | Doshy cannot reach Home Assistant, so the entity list is empty. + Try again / Waiting for Home Assistant |
| `advisor-card.tsx` | Routine created in Home Assistant | Routine added to Home Assistant |
| `command-assist.tsx` | Assist is thinking… | Assist is working... |

### Live data, insight and environment: about 60 strings (25 listed)

| File | Before | After |
|---|---|---|
| `calendar-parts.tsx` | Delete / Delete which? / Yes, delete | Remove / Remove which? / Yes, remove |
| `map zone/person editors` | Delete... / Delete zone / Delete person | Remove... / Remove zone / Remove person |
| `homes/home-row.tsx` | Delete / Delete home / Delete and switch n plans | Remove / Remove home / Remove and switch n plans |
| `utilities-bar, circuit-bar` | Delete pipe / Delete circuit | Remove pipe / Remove circuit |
| `polyhaven browser` | Retry (when online) | Try again |
| `stats-panel.tsx` | UPDATED 10:32 / SYNCING | Updated 10:32 / Syncing |
| `timeline.tsx` | REPLAY <time> | Replay <time> |
| `status-chips.tsx` | OFF / HEATING / IDLE | Off / Heating / Idle |
| `live-bar-parts.tsx` | OCCUPIED / EMPTY | Occupied / Empty |
| `sky-chart.tsx` | ISS (optional external position) | ISS position (needs internet) |
| `sky-chart.tsx` | ISS disabled by server external-data setting. | The ISS is switched off in the server settings. |
| `compact-sky.tsx / sky-commands.utils.ts` | auto (from HA) / Follows HA | auto (from Home Assistant) / Follows Home Assistant |
| `live-sky.utils.ts` | no weather entity found (clear sky) | no weather found in Home Assistant (clear sky) |
| `leaks-controls.tsx` | or a weather entity | or a weather integration |
| `calendar-panel.tsx` | (Settings, Devices & services, add the Local Calendar) | (in Home Assistant, add the Local Calendar integration) |
| `network-panel.tsx` | Link a piece to a Home Assistant device tracker | Link a device to a Home Assistant tracker |
| `water/circuit panels` | ...pick Pipes in the Edit group of Tools or the edit strip, draw... | In Plan mode pick Pipes, draw the supply and place the shut-off valves. |
| `wall.utils.ts` | Advisor Today | Advisor today |
| `mdi-icons icon-settings.tsx` | A linked device wears the icon | A linked device shows the icon |
| `hdri-picker.tsx` | ISS polling waits for night (sky) / Loading the sky... | read again when it gets dark / skeleton named Loading the sky |
| `home-row.tsx` | The home could not be deleted | The home could not be removed |
| `many panels` | 'Loading...' paragraphs | named skeletons (Loading events, Loading your homes, Opening the home, ...) |

### Plans, editing and catalog: about 40 strings (Delete->Remove across 17 spots)

| File | Before | After |
|---|---|---|
| `plans/presentation/plan-card.tsx` | Delete / Delete plan | Remove / Remove plan |
| `plans/presentation/plan-manager.tsx` | Dismiss; Delete one to make room | Close; Remove one to make room |
| `plan-editor/presentation/building-level.tsx` | Delete level | Remove level |
| `plan-editor/presentation/*inspector, pillar, void, opening-fields, annotate-bar, quick-toolbar` | Delete | Remove |
| `catalog/presentation/catalog-drawer.tsx, catalog-card.tsx, part-panel.tsx` | Delete ... | Remove ... |
| `garden/presentation/ground-panel.tsx` | Delete / Delete removes it. | Remove / Remove takes it away. |
| `trace/presentation/trace-suggestions.tsx` | ADD WALL / DISCARD (SVG literal caps) | Add wall / Remove |
| `trace/presentation/trace-walls.tsx` | add or discard it | add or remove it |
| `plans/presentation/room-rail.tsx` | OCCUPIED / EMPTY; +x.xx M | Occupied / Empty; m |
| `plan-editor/presentation/mdi-picker.tsx` | ... (DOSHY_EXTERNAL_DATA=0) ... | env name removed |
| `plan-editor/presentation/curtain-automation.tsx` | ... (HOUSEY_AUTOMATION=off) | env name removed |
| `plan-editor/presentation/item-link.tsx` | A pet tracker (device_tracker or person) | A pet tracker |
| `plan-editor/presentation/room-items.tsx` | Nothing matches. / Nothing here yet. | No item matches that name. / No items here yet. Add furniture from the Furniture drawer. |
| `plan-editor/presentation/room-link.tsx` | Retry areas / Loading areas | Try again / skeleton 'Loading areas' |
| `plan-editor/presentation/plan-inspector.tsx` | delete and redraw to resize | remove and redraw to resize |
| `site/presentation/site-city-block.tsx` | until you delete it there | until you remove it there |

## Deferred and not verified

- **Tools sheet, Scene popover and the cards** (device, camera, curtain, washing machine) are lazy chunks with no placeholder: they open from a button on screen and are small, but on a slow Pi the first open can show nothing for a moment. A `PanelLoading` for them needs their exact place; not done.
- **Devices, automation and alerts:** Sheet-level aria/hint copy in arrival-fields.tsx and the 'Garden lights' example in its help text left as is (a real example, not a feature name).
- **Devices, automation and alerts:** device-card light sliders keep the short labels Bright/Temp/Sat (widths unverified, no browser run).
- **Devices, automation and alerts:** Files already over 300 lines (arrival-sheet.sheet 570, advisor-panel 593, device-card 524, media-panel 381, maintenance-panel ~360) grew by a few lines; not split.
- **Devices, automation and alerts:** Not run per instructions: tsc, lint, next build, full vitest. Only my touched test files were run with vitest (all green) and check-style is clean. Camera frame got a new `.cc-frame.nopic` CSS rule (no numeric literals).
- **Live data, insight and environment:** Command palette microphone failure is still screen-reader-only (command-mic.tsx sr-only alert); a visible message with Try again needs a palette layout slot I did not want to restyle.
- **Live data, insight and environment:** Snapshot progress failure bar has no Try again (the options live in the closed Share dialog); user records again from Share.
- **Live data, insight and environment:** Kept as plain-by-source, no change: map.screen info.message (server tile route sentences), guest-viewer screen.message (typed GuestFail from our own API), homes lastError / probe error text (core ha-probe.utils sentences). All authored in our code; the lead's grep will still list the .message lines.
- **Live data, insight and environment:** 'Studio' left in hdri-picker/polyhaven filters because it is a real Environment option (plan-glyph.tsx, owned by another group) and a real Poly Haven category.
- **Live data, insight and environment:** 'My pieces' (catalog tab name MY_PIECES) not renamed in sharing copy: it is owned by catalog.
- **Live data, insight and environment:** Ran vitest only on test/features dirs of my group: 1372 + 693 tests pass (including updated tests). No typecheck/lint run (lead verifies).
- **Plans, editing and catalog:** Only the 3 new test files were run (7 tests pass) plus node scripts/arch/check-style.mjs (clean); no typecheck/lint/full vitest, so the JSX edits (PanelState/ErrorState wiring, the useTraceDetect .catch union type) are unverified by tsc. Skipped on purpose: R3F/scene3d model-mesh load failures (render code, models feature); measure, walkthrough, vegetation, tools have no panel bodies; plan icon label 'Studio' kept (a real plan icon option with a persisted key); site/trace errors still render a single plain sentence from existing hooks rather than a Details disclosure (no raw text is available there). Stale plan-picker/plan-sync copy not reworded beyond what is listed.

## How to re-check

```
grep -rnE "error\.message|e\.message|err\.message|String\((e|err|error)\)|errorMessage\(" src/features/*/presentation src/app/_shell src/core/components
node scripts/arch/check-style.mjs
```

For a panel, block its request in the browser (a route abort on the request in DevTools), open it and look for the plain sentence and Try again; unblock it and press Try again.
