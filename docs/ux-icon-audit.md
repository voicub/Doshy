# Icon-only controls

Every button, link or role=button under src that shows only an icon (or a glyph such as a cross), found with a static scan (the TypeScript parser) of every .tsx: **133 controls**. Phase 0 of [ux-redesign-plan.md](ux-redesign-plan.md) asks for it; the rules it checks against are "Icon rules" in [design-system.md](design-system.md): an icon-only control needs an accessible name (`aria-label`) and a pointer tooltip, and navigation icons need a visible label too. A `data-tip` (our hover label) is not an accessible name; a name built at run time counts as named. Regenerate with `node scripts/arch/icon-audit.mjs --write`. Paths are plain text on purpose: a later file move does not break the doc path check. This is a snapshot, re-run it after each phase.

| Status | Count | What to do |
|---|---|---|
| No accessible name | 0 | add `aria-label` (listed below, none expected) |
| Props spread, name unknown | 0 | check that the spread carries an `aria-label` |
| Tooltip only (`title`, no `aria-label`) | 0 | add `aria-label` with the same text |
| Dock buttons (`DockButton`, named by its required `label`) | 0 | the icon wall of phase 2: each becomes a labelled tile in the Tools sheet |
| `aria-label`, icon is a standard action (close, back, step, add, delete, edit) | 93 | fine as icon-only; keep the pointer tooltip |
| `aria-label`, icon is not a standard action | 40 | review: a visible label, or a place in the Tools sheet or a labelled group |

By folder (all statuses):

| Folder | Icon-only controls |
|---|---|
| src/features/mobile | 42 |
| src/features/devices | 12 |
| src/app/_shell | 11 |
| src/features/plan-editor | 10 |
| src/core/components | 7 |
| src/features/catalog | 6 |
| src/features/map | 6 |
| src/features/plans | 5 |
| src/features/replay | 4 |
| src/features/scenes | 4 |
| src/features/site | 4 |
| src/features/utilities | 4 |
| src/features/calendar | 3 |
| src/features/walkthrough | 3 |
| src/features/appliances | 2 |
| src/features/cars | 2 |
| src/features/commands | 2 |
| src/features/utilities-layers | 2 |
| src/features/automations | 1 |
| src/features/homes | 1 |
| src/features/live | 1 |
| src/features/scene3d | 1 |

## No accessible name

None. Every native icon-only control carries an `aria-label`, a `title`, or a wrapper that requires a label.

## Tooltip only: add aria-label

None.

## Review: icon-only with an aria-label, icon is not a standard action

Proposed label is the current accessible name; the question is whether the icon alone is enough on the screen.

| Where | Element | Icon | Name today |
|---|---|---|---|
| src/app/_shell/live-bar.tsx:66 | button .lb-edit | MapPinLine | Who is where |
| src/core/components/ui/sheet.tsx:146 | button .sheet-grab |  | name it |
| src/features/cars/presentation/plate-fit-panel.tsx:155 | button .btn | Less | less (check) |
| src/features/cars/presentation/plate-fit-panel.tsx:176 | button .btn | More | more (check) |
| src/features/catalog/presentation/catalog-card.tsx:121 | button | Star | Favourite |
| src/features/commands/presentation/command-mic.tsx:32 | button | Microphone | microphone (check) |
| src/features/devices/presentation/media-bits.tsx:150 | button .mp-btn | SpeakerSlash, SpeakerHigh | Mute |
| src/features/devices/presentation/media-panel.tsx:291 | button .mp-btn | Power | Power |
| src/features/devices/presentation/mini-player.tsx:79 | button .mp-btn | SpeakerHigh | Volume |
| src/features/devices/presentation/room-devices.tsx:225 | button .rd-sw |  | name it |
| src/features/devices/presentation/room-devices.tsx:235 | button .rd-info | Info | More information |
| src/features/homes/presentation/home.form.tsx:204 | button .btn | EyeSlash, Eye | Hide |
| src/features/map/presentation/map-view.tsx:244 | button .map-btn | CornersOut | Show everything |
| src/features/mobile/presentation/cards/cameras-card.tsx:79 | button |  | name it |
| src/features/mobile/presentation/cards/covers-card.tsx:83 | button .mv-btn | Stop | stop (check) |
| src/features/mobile/presentation/cards/media-card.tsx:99 | button .mv-btn | Power | Power |
| src/features/mobile/presentation/cards/media-now.tsx:81 | button .mvm-btn | Power | Power |
| src/features/mobile/presentation/cards/orb-button.tsx:133 | button .mvl-orb | Lightbulb | lightbulb (check) |
| src/features/mobile/presentation/cards/scene-posters.tsx:96 | button |  | name it |
| src/features/mobile/presentation/mobile-edit-card.tsx:61 | button .me-grip | DotsSixVertical | dots six vertical (check) |
| src/features/mobile/presentation/mobile-edit-toolbar.tsx:109 | button .icon-btn | Palette | Look |
| src/features/mobile/presentation/mobile-edit-toolbar.tsx:119 | button .icon-btn | GearSix | All settings |
| src/features/mobile/presentation/mobile-table.tsx:176 | button .mvt-btn | SlidersHorizontal | Choose columns |
| src/features/plan-editor/presentation/edit/flow-panel.tsx:54 | button .icon-btn | ArrowsLeftRight | Swap the two ends |
| src/features/plan-editor/presentation/edit/quick-toolbar.tsx:135 | button .quick-btn | ArrowLineDown | Lower by 5 centimetres, hold Shift for 1 |
| src/features/plan-editor/presentation/edit/quick-toolbar.tsx:145 | button .quick-btn | ArrowLineUp | Raise by 5 centimetres, hold Shift for 1 |
| src/features/plan-editor/presentation/edit/quick-toolbar.tsx:157 | button .quick-btn | Stack | Pick another piece at this spot |
| src/features/plan-editor/presentation/edit/quick-toolbar.tsx:166 | button .quick-btn | LockSimple, LockSimpleOpen | lock simple (check) |
| src/features/scene3d/presentation/room-floor.tsx:205 | button .chip-dev | ListBullets | list bullets (check) |
| src/features/site/presentation/site-align-bar.tsx:34 | button .btn | a. | a. (check) |
| src/features/site/presentation/site-align-controls.tsx:85 | button .btn | a. | a. (check) |
| src/features/utilities-layers/presentation/wifi-survey-bar.tsx:52 | button .ul-btn |  | Weaker by 1 |
| src/features/utilities-layers/presentation/wifi-survey-bar.tsx:68 | button .ul-btn |  | Stronger by 1 |
| src/features/utilities/presentation/utility-bar.tsx:115 | button .mz-chip |  | Move pipe left |
| src/features/utilities/presentation/utility-bar.tsx:118 | button .mz-chip |  | Move pipe right |
| src/features/utilities/presentation/utility-bar.tsx:121 | button .mz-chip |  | Move pipe up |
| src/features/utilities/presentation/utility-bar.tsx:124 | button .mz-chip |  | Move pipe down |
| src/features/walkthrough/presentation/walk-hud.tsx:152 | button .walk-btn | MapTrifold | Mini-map |
| src/features/walkthrough/presentation/walk-hud.tsx:162 | button .walk-btn | SlidersHorizontal | Walk settings |
| src/features/walkthrough/presentation/walk-hud.tsx:172 | button .walk-btn | Question | How to walk |

## Dock buttons (the icon wall)

None.

