# Design system (plan)

Status: **a proposal, nothing here is implemented yet.** It is the design-system part of [ux-redesign-plan.md](ux-redesign-plan.md) and the answer to finding D1 of [ux-audit.md](ux-audit.md). Everything below is **additive**: no existing token changes value, Neon stays pixel for pixel, the six themes and the contrast test keep working ([themes.md](themes.md)).

## What exists and stays

| Part | Where | Verdict |
|---|---|---|
| Colour tokens, six themes, status palettes, accent picker, contrast test | `src/app/theme-tokens.css`, `src/core/lib/theme.utils.ts`, `test/app/theme-tokens.test.ts` | Keep as is. Colour is the solved part. |
| Z-index ladder and HUD slots | `src/app/layers.css`, `src/core/components/ui/hud-slots.css` | Keep. The fix is to use it: 96 numeric `z-index` literals remain beside 41 variables. |
| Fonts | Geist Sans (body) and Geist Mono (labels, numbers) via `geist/font` in `src/app/layout.tsx` | Keep. Mono capitals are the HUD signature. |
| Icons | one library, Phosphor (`@phosphor-icons/react`, 225 imports) | Keep; add rules below. |
| Corner brackets and hairline panels (`hud brackets`) | `src/app/globals.css` | Keep as the Doshy signature. |
| Quality tiers, Eco rules (no blur, no endless pulses) | `knobs()` in `src/core/lib/quality.store.ts` | Keep; elevation and motion tokens below honour them. |
| UI size (`--ui-scale`, `data-ui-size`) | `src/app/kiosk.css` | Keep: the type scale is in CSS pixels before the zoom. |

## What is missing (the audit numbers)

183 CSS files and 34.9 k lines hold 25 distinct `font-size` pixel values in 373 declarations (none from a variable, some at 3.5 to 5 px), 22 distinct `border-radius` values, 81 hex literals outside the theme files, 8 distinct transition durations and 96 numeric `z-index` values. There is no spacing scale, no elevation scale, no motion tokens and no minimum target size token. The fix is a small set of tokens plus a ratchet that stops the numbers growing.

## Tokens to add

One new file, `design-tokens.css` next to `theme-tokens.css`, imported once by the layout. The values below are the proposal; the old-to-new map is what the migration uses.

### Type

| Token | Value | Use |
|---|---|---|
| `--fs-xs` | 11px | smallest allowed text: mono captions, units, badges. Never below. |
| `--fs-sm` | 12px | secondary text, table cells, chips |
| `--fs-md` | 14px | body and list rows in panels and sheets |
| `--fs-lg` | 16px | panel titles, room names in cards, buttons on touch |
| `--fs-xl` | 20px | sheet titles, big readings |
| `--fs-2xl` | 28px | the one number a card is about (temperature, power) |
| `--lh-tight` / `--lh-body` | 1.15 / 1.4 | |
| `--tracking-caps` | .08em | mono uppercase labels |

Two text styles carry the identity: **Label** (Geist Mono, `--fs-xs`, uppercase, `--tracking-caps`, `--text-dim`) and **Body** (Geist Sans, `--fs-md`, `--text`). Wall text (the room rail and values read from two metres) is `--fs-md` or larger.

Old to new: 3.5, 4, 5, 9, 9.5, 10, 10.5, 11, 11.5 -> `--fs-xs` (the 3.5 to 5 px ones are probably glyph tricks and need a look each); 12, 12.5 -> `--fs-sm`; 13, 13.5, 14, 15 -> `--fs-md`; 16, 17, 18, 19 -> `--fs-lg`; 20, 22 -> `--fs-xl`; 30, 34 -> `--fs-2xl`.

### Space and size

| Token | Value |
|---|---|
| `--sp-1` ... `--sp-7` | 4, 8, 12, 16, 24, 32, 48 px (base 4) |
| `--hit` | 44px on `(pointer: coarse)`, 32px with a mouse: the minimum size of anything tappable |
| `--icon-sm`, `--icon`, `--icon-lg` | 16, 20, 24px (Phosphor `regular`; 24 in the bottom bar) |

`--hud-edge` (20px) and `--hud-gap` (12px) in `src/app/layers.css` stay and are the same scale (`--sp-4` plus `--sp-1`, `--sp-3`). A target smaller than `--hit` pads its hit area with a pseudo element (the 32 px in-scene markers).

### Radius, elevation, motion

| Token | Value | Use |
|---|---|---|
| `--r-sm` | 4px | chips, inputs, small buttons |
| `--r-md` | 8px | buttons, cards, rows |
| `--r-lg` | 14px | sheets, popovers, the dock |
| `--r-pill` | 999px | toggles, pills |
| `--r-0` | 0 | the bracketed HUD frame (signature) |
| `--elev-1` | hairline `--border` plus `--shade-35` | resting widgets |
| `--elev-2` | hairline plus `--shade-50` and 24px blur | panels, sheets |
| `--elev-3` | `--elev-2` plus `--scrim` behind | modals, the palette |
| `--dur-1` / `--dur-2` / `--dur-3` | 120 / 200 / 320 ms | press and hover / panel and chip / sheet and mode change |
| `--ease-out` | `cubic-bezier(.2, .8, .2, 1)` | everything that enters |
| `--ease-in` | `cubic-bezier(.4, 0, 1, 1)` | everything that leaves (shorter: `--dur-1`) |

Old to new radius: 1 to 4 -> `--r-sm`; 5 to 10 -> `--r-md`; 11 to 18 -> `--r-lg`; 20 and above except pills -> `--r-lg`; 999 -> `--r-pill`. Motion: Eco, `prefers-reduced-motion` and the `data-saver` screensaver set all durations to 0 (one rule, in the token file). Blur lives only in `--elev-2` and `--elev-3`, and Eco swaps it for the solid `--panel-solid` (the rule already in small-screens.md, made structural).

### Text on the picture

A new rule rather than a token: **text that sits on the 3D picture always has a backing.** Two tokens, built from existing ones so every theme keeps its contrast test:

- `--scene-text-bg`: `rgb(var(--panel-rgb) / .78)`, with `--panel-k` applied on light themes. The backing for the room rail, the brand sub-line and any label over the scene.
- `--scene-text`: `--text-2` on that backing. The theme test gains one more pair: `--text-2` on `--scene-text-bg` over the worst scene colours (white and black) must reach 4.5:1.

## Components

Each is a presentation component in `src/core/components/ui` (shared) or its feature, with all states in one CSS block and a story-like entry on the prototype. "States" means default, hover, pressed, focus-visible, selected, disabled, loading, error; a component lists only the ones that apply.

| Component | Variants | Notes |
|---|---|---|
| **Button** | primary (accent fill), secondary (border), ghost, danger, icon, icon with label | min height `--hit`; label always visible in nav surfaces; loading shows a spinner and keeps width |
| **Chip** | status (dot plus text), filter (toggle), count | never the only carrier of a state: colour plus shape or text |
| **Segmented** | 2 to 5 options | one control for "choose one": replaces the Layer and Show rows and the Eco to Ultra choice |
| **Switch** | default | 44 x 24 hit area minimum; label on the left |
| **Slider** | single, range | value shown; `Increase` and `Decrease` buttons on touch |
| **Select / Menu** | native on touch, popover on pointer | |
| **Tabs** | 2 to 5 | in sheets and panels, scroll with fade edges |
| **Panel** (side) | left, right | one per edge, 400px (480 for statistics), header with title, optional subtitle, close; `role="dialog"` `aria-modal="false"`, focus moves in and returns to the opener |
| **Sheet** | bottom (portrait), side (landscape) | detents peek, half, full; grabber; swipe, Esc, scrim tap and the back gesture close; `aria-modal="true"` below `regular` |
| **Popover / Flyout** | anchored | tool groups, the Layers popover, theme menu; closes on outside press and Esc |
| **Tooltip** | pointer only | never the only label; touch uses long press for the same text |
| **Notice** | info, success, warning, critical | the single alert surface (banner or toast by priority), see the plan; `role="status"`, or `role="alert"` only for critical |
| **Card** | room, device row, metric | one metric style: Label above, `--fs-2xl` number, unit in `--fs-sm` |
| **List row** | with leading icon, switch, trailing value | 44px, whole row is the hit area |
| **Empty state** | with action | icon, one sentence of cause, one primary action |
| **Skeleton** | rail, card, list | a calm fill of `--sunken`, no shimmer on Eco |
| **Error state** | inline, panel | plain-language cause, what still works, Retry; the raw error text goes under a "Details" disclosure |
| **Key hint** | Cmd K, Esc | shown only with a fine pointer |

Already in `src/core/components/ui` and to be extended, not replaced: Segmented (`segmented.tsx`), Sheet (`sheet.tsx`, `sheet.css`), the panel frame (`hud-panel.tsx`), the tooltip layer (`tip-layer.tsx`), the dock button (`dock-button.tsx`), the command palette in `src/features/commands/presentation/command-palette.tsx`, the theme picker (`theme-picker.tsx`), the number and step fields. New or to be consolidated into one shared component: Notice, Chip, Switch with a 44 px hit area, Empty and Error state, Skeleton, Popover, and the Tools tile (several features style their own chips and switches today).

## Icon rules

1. One library, one weight: Phosphor `regular` at `--icon` (20), `--icon-lg` (24) in the bottom bar; `fill` only for the selected state of a bar item.
2. Navigation icons always have a text label under or beside them (bottom bar, Tools sheet tiles, tool groups). An icon-only button is allowed only for a close, back, undo or redo and for toolbar buttons that sit next to a labelled group, and it carries `aria-label` and a pointer tooltip.
3. One icon, one meaning: Layers is the stack, History is the clock, Events is the list with a magnifier, Tools is the grid. No icon is reused for two features. (Today the dock already shows the same "sparkle" shape for Scenes and Night sky and the same "bulb" shape for Routines and Advisor, which only a tooltip tells apart; see the dock in `desktop-live.webp`.)
4. Status is never icon colour alone: the status dot, shape and text pair (the colour-blind palettes already do this in the picker).
5. Device markers in the scene keep their own style (they are scene objects) but get a 44px invisible hit area on touch.

## Layout primitives (reuse, do not reinvent)

- **Slots** (`hud-top`, `hud-left`, `hud-right`, `hud-bottom`) stay the only way to place a floating piece; the plan adds one slot, `hud-notices`, inside `hud-top`.
- **Bottom bar** is the same component in all layouts: four modes plus Tools, 56px on touch, 46px with a mouse.
- **Sheets** replace panels below the `regular` breakpoint. A panel and a sheet are the same component with a different presentation (`presentation="panel" | "sheet"`), so a feature writes its body once.
- **Density.** `html[data-density]` is `comfortable` (touch, `--hit` 44) or `compact` (mouse, `--hit` 32); derived from `data-coarse` and `data-vp`, not a user setting.

## Governance

- A CSS ratchet, `check-css.mjs` in `scripts/arch`, in the style of the coverage ratchet: it counts numeric `font-size` px values, `border-radius` px values, numeric `z-index` and hex literals outside theme files, compares with a committed baseline and fails when a count goes up (and tells you to lower the baseline when it goes down). New CSS uses the variables; old CSS is migrated feature by feature, so the numbers fall without a flag day.
- `npm test` keeps the contrast test; the new `--scene-text` pair joins it.
- The prototype (`ux-prototypes/index.html`) is the visual reference for the components until they exist in code. It reads the real `src/app/theme-tokens.css`.
- Docs: this page moves from "plan" to "reference" as each phase lands and is linked from [themes.md](themes.md) and [small-screens.md](small-screens.md).
