# Design system

Status: **phases 0, 2, 4 and 7 are built, and the Atelier foundation (visual-direction.md) on top of them** (phase 7: Settings and the panel states, [settings.md](settings.md); phase 4: the Notices tray, [notices.md](notices.md)) (phase 0: tokens, five primitives, the contrast pair, the CSS ratchet, the icon audit; phase 2: the mode bar and the Tools sheet, see [tools.md](tools.md)); sections marked *plan* are not built yet. It is the design-system part of [ux-redesign-plan.md](ux-redesign-plan.md) and the answer to finding D1 of [ux-audit.md](ux-audit.md). Everything is **additive**: no existing token changed value, Neon is pixel for pixel what it was, the six themes and the contrast test keep working ([themes.md](themes.md)). Little of the app uses the new tokens yet; the later phases do, and the ratchet below makes sure the old literals only go down.

## What exists and stays

| Part | Where | Verdict |
|---|---|---|
| Colour tokens, six themes, status palettes, accent picker, contrast test | `src/app/theme-tokens.css`, `src/core/lib/theme.utils.ts`, `test/app/theme-tokens.test.ts` | Keep as is. Colour is the solved part. |
| Z-index ladder and HUD slots | `src/app/layers.css`, `src/core/components/ui/hud-slots.css` | Keep. The fix is to use it: 96 numeric `z-index` literals remain beside 41 variables. |
| Fonts | Geist Sans (UI) and Geist Mono (data) via `geist/font`, plus **Newsreader** (display serif, `public/fonts/`, `next/font/local`) in `src/app/layout.tsx` | Keep Geist. The serif is for titles, big numerals and the wordmark; see [visual-direction.md](visual-direction.md). The older themes keep mono capitals as labels. |
| Icons | one library, Phosphor (`@phosphor-icons/react`, 225 imports) | Keep; add rules below. |
| Corner brackets and hairline panels (`hud brackets`) | `src/app/globals.css` | Keep as the Doshy signature. |
| Quality tiers, Eco rules (no blur, no endless pulses) | `knobs()` in `src/core/lib/quality.store.ts` | Keep; elevation and motion tokens below honour them. |
| UI size (`--ui-scale`, `data-ui-size`) | `src/app/kiosk.css` | Keep: the type scale is in CSS pixels before the zoom. |

## What was missing (the audit numbers)

183 CSS files and 34.9 k lines held 25 distinct `font-size` pixel values in 373 declarations (none from a variable, some at 3.5 to 5 px), 22 distinct `border-radius` values, 8 distinct transition durations and 96 numeric `z-index` values. There was no spacing scale, no elevation scale, no motion tokens and no minimum target size token. The tokens below are the fix and the ratchet (Governance) stops the numbers growing.

## Tokens (as built)

One file, `src/app/design-tokens.css`, imported by `src/app/layout.tsx` right after `src/app/theme-tokens.css`, so every theme gets it. It only adds names. Tokens built from theme colours (`--scene-text-bg`, `--elev-*`) sit in the same `:root, [data-theme]` selector as the derived block of the theme file, so a swatch or preview tile with its own `data-theme` shows its own theme. The header of the file is the cheat sheet; `docs/ux-prototypes/primitives.html` draws every token (below).

### Fonts

| Token | Value | Use |
|---|---|---|
| `--font-display` | Newsreader, then Iowan Old Style, Palatino, Georgia | titles, big numerals, the wordmark (17 px and up) |
| `--font-ui` | Geist Sans | text and controls |
| `--font-data` | Geist Mono | identifiers, code, key hints |
| `--font-label`, `--font-title`, `--font-numeral`, `--font-brand` | role tokens: in the older themes mono, sans, mono, mono; in Atelier the UI sans, the display serif, the display serif, the display serif | what a rule means by "a label", "a title", "a big reading", "the wordmark": write these in new CSS, not the face |
| `--sans` | `--font-ui` | the older name of the UI face. `--mono` is retired: nothing defines or uses it, and the CSS ratchet metric `monoToken` fails if it comes back |
| `--title-k`, `--numeral-k` | 1 (Atelier 1.2 and 1.25) | scale a title or a figure that moved to the serif, which reads smaller than Geist at the same size: `calc(var(--fs-lg) * var(--title-k))` |

### Type

| Token | Value | Use |
|---|---|---|
| `--fs-xs` | 11px | smallest allowed text: mono captions, units, badges. Never below. |
| `--fs-sm` | 12px | secondary text, table cells, chips |
| `--fs-md` | 14px | body and list rows in panels and sheets |
| `--fs-lg` | 16px | panel titles, room names in cards, buttons on touch |
| `--fs-xl` | 20px | sheet titles, big readings |
| `--fs-2xl` | 28px | the one number a card is about (temperature, power) |
| `--fs-3xl` | 40px | a hero reading: the clock, the temperature of the room in view (display numerals) |
| `--fs-brand` | 12px (Atelier 16px) | the wordmark |
| `--lh-tight` / `--lh-body` / `--lh-display` | 1.15 / 1.4 / 1.1 | |
| `--tracking-caps` | .08em (Atelier .12em) | uppercase labels |
| `--tracking-eyebrow`, `--tracking-brand` | .16em, .44em (Atelier .14em, .34em) | the small-caps label, the wordmark |
| `--fw-title`, `--fw-label`, `--fw-state-title` | 500, 500, 600 (Atelier 450, 500, 500) | weights; the serif is lighter |

Three text styles carry the identity: **Label** (`.eyebrow`: `--font-label`, `--fs-xs`, uppercase, `--tracking-eyebrow`, `--text-dim`), **Body** (Geist Sans, `--fs-md`, `--text`) and **Numeral** (`.numeral`: `--font-numeral`, tabular lining figures, `--text` or `--hi`). Wall text (the room rail and values read from two metres) is `--fs-md` or larger. The scale is in CSS pixels before the `--ui-scale` zoom of `src/app/kiosk.css`.

Old to new: 3.5, 4, 5, 9, 9.5, 10, 10.5, 11, 11.5 -> `--fs-xs` (the 3.5 to 5 px ones are probably glyph tricks and need a look each); 12, 12.5 -> `--fs-sm`; 13, 13.5, 14, 15 -> `--fs-md`; 16, 17, 18, 19 -> `--fs-lg`; 20, 22 -> `--fs-xl`; 30, 34 -> `--fs-2xl`.

### Space and size

| Token | Value |
|---|---|
| `--sp-1` ... `--sp-7` | 4, 8, 12, 16, 24, 32, 48 px (base 4) |
| `--hit` | 32px with a mouse, 44px under `@media (pointer: coarse)`: the minimum size of anything tappable |
| `--icon-sm`, `--icon`, `--icon-lg` | 16, 20, 24px (Phosphor `regular`; 24 in the bottom bar) |

Density follows the pointer, not the screen size: a 1280x800 touch panel gets 44 and a small window with a mouse keeps 32. This is the same `matchMedia('(pointer: coarse)')` that writes `data-coarse` on `<html>`, so no extra attribute was added. `--hud-edge` (20px) and `--hud-gap` (12px) in `src/app/layers.css` stay and are the same scale. A target smaller than `--hit` pads its hit area with a pseudo element (the 32 px in-scene markers).

### Radius, elevation, motion

| Token | Value | Use |
|---|---|---|
| `--r-sm` | 2px (was 4) | chips, inputs, small buttons |
| `--r-md` | 4px (was 8) | buttons, cards, rows |
| `--r-lg` | 8px (was 14) | sheets, popovers, the mode bar |
| `--r-pill` | 999px | toggles, pills, counts: only where the shape means something |
| `--r-0` | 0 | the bracketed HUD frame (signature); the old `--r` (2px, 3px in Atelier) stays for existing rules |
| `--hairline` | `1px solid var(--border)` | the line of a plate |
| `--hl`, `--hl-strong` | inset 1px top highlight of `--hl-rgb` at 7 % and 14 % | the lit edge of a plate |
| `--lift-1/2/3` | two soft layers each: a close contact shadow and a wide ambient one (`--shade-*`) | the shadow of a surface that draws its own edge |
| `--elev-1` | ring `--border`, `--hl`, `--lift-1` | resting widgets |
| `--elev-2` | ring, `--hl`, `--lift-2` | panels, sheets |
| `--elev-3` | ring `--border-strong`, `--hl-strong`, `--lift-3` | modals, the palette (with `--scrim` behind) |
| `--rule`, `--rule-soft`, `--tick`, `--orn`, `--bracket` | the line, the fainter line under it, corner marks, the ornament, the HUD brackets (`--accent` in the older themes, `--tick` in Atelier) | engraved rules, registration ticks, the diamond of `.rule` |
| `--orn-size`, `--tick-len` | 7px, 8px | the diamond, the corner marks |
| `--paper` | `none`; in Atelier a 160px SVG grain tile (`none` again on Eco) | `background-image` of a plate, sheet or `.hud` panel: a static background of the surface, no repaint of its own |
| `--sheet-fill`, `--hud-fill` | 97 % panel and the 55 % glass (Atelier: `--panel-solid` and `--elev-fill`) | the fill of a popover or dialog full of small text, and of a `.hud` panel over the scene |
| `--focus-halo` | 5px ring of the accent at 16 % | the soft halo round the 2px focus outline |
| `--elev-fill` / `--elev-blur` | `--panel` (94 %; the 55 % `--glass` failed 4.5:1 for text over a white wall on the dark themes) / `blur(var(--blur)) saturate(120%)` | the fill and backdrop filter of a floating panel; **Eco and `prefers-reduced-transparency` swap them for `--panel-solid` and `none`** (the rule of small-screens.md, made structural) |
| `--dur-1` / `--dur-2` / `--dur-3` | 140 / 240 / 380 ms (was 120 / 200 / 320) | press and hover / panel and chip / sheet and mode change |
| `--ease-out` | `cubic-bezier(.16, 1, .3, 1)` (was `.2, .8, .2, 1`) | everything that enters: a long soft settle |
| `--ease-soft` | `cubic-bezier(.33, 0, .2, 1)` | changes in place (colour, opacity, size) |
| `--ease-in` | `cubic-bezier(.4, 0, 1, 1)` | everything that leaves (shorter: `--dur-1`) |
| `--rise` | 6px | the travel of an entering thing: `@keyframes soft-rise` and `.rise-in` in `src/app/refined.css` |

Old to new radius: 1 to 4 -> `--r-sm`; 5 to 10 -> `--r-md`; 11 to 18 -> `--r-lg`; 20 and above except pills -> `--r-lg`; 999 -> `--r-pill` (the mapping is by role; the scale itself is smaller since the Atelier foundation, and it applies to every theme). Motion: Eco (`html[data-lite]`), the screensaver (`html[data-saver]`) and `prefers-reduced-motion` set all three durations to 0ms, one rule in the token file, so a component that writes `transition: ... var(--dur-1)` needs no rule of its own. `test/app/theme-tokens.test.ts` checks the zeroing, the 11px floor and the 32/44 hit size.

### Text on the picture

A rule rather than a colour: **text that sits on the 3D picture always has a backing.** Two tokens built from existing ones:

- `--scene-text-bg`: `rgb(var(--panel-rgb) / calc(0.85 * var(--panel-k)))`. The backing for the room rail, the brand sub-line and any label over the scene.
- `--scene-text`: `--text-2`.

The theme test proves, for **all six themes and the three status palettes**, that `--text`, `--text-2` and `--text-3` reach 4.5:1 on the backing over a pure white and a pure black scene (7:1 on High contrast). The plan proposed an alpha of .78; at .78 the dim text of the dark themes failed over a white scene, .85 passes with margin on every theme. **Status-coloured text (`--ok-text`, `--warn-text`, `--bad-text`, `--info-text`) is not covered**: those colours are tuned for a dark page and some palettes fail over a white scene even at the usual .94 panel alpha, so put them on `--panel-solid` (a chip or the Notice row), not on the backing.

## Components

Each is a presentation component in `src/core/components/ui` (shared) or its feature, with all states in one CSS block. "States" means default, hover, pressed, focus-visible, selected, disabled, loading, error; a component lists only the ones that apply. **Built** = in code since phase 0; **Exists** = in the repo before, to be extended; **Plan** = a later phase.

| Component | Variants | Status | Notes |
|---|---|---|---|
| **Notice** | info, success, warning, critical | Built: `src/core/components/ui/notice.tsx` | the single alert surface. Props: `severity`, `title`, children (detail text), `actions` (`{label, onClick}`, inline buttons at `--hit`), `onDismiss` and `dismissLabel` (close button), `layout` (`row` or `banner`). `role="alert"` for critical only, `role="status"` for the rest, never both for one event; the severity icon (info, check, warning triangle, octagon) says it as well as the colour. `actions` may carry an `icon` (shown alone below 640 px, the label stays the accessible name). Phase 4: every banner, toast and chip is one of these in the **Notices tray** ([notices.md](notices.md)) |
| **Banner** | warning, critical | Built: `banner.tsx` | a Notice in the `banner` layout (full width, a tint of its severity over `--panel-solid`, square, bottom rule) plus `more` for a "+N more" count of the notices waiting behind it |
| **Skeleton** | lines, block, circle | Built: `skeleton.tsx` | one status region with a name (`label`), `aria-busy`, bars `aria-hidden`; fill is `rgb(var(--fg-rgb) / .08)` so it shows on dark and light themes; opacity pulse only, **off on Eco**, and the global reduced-motion rule stops it |
| **EmptyState** | with or without icon and action | Built: `empty-state.tsx` | icon, `title`, one sentence of cause (`text`), one primary `action` node |
| **ErrorState** | with Retry, with Details | Built: `error-state.tsx` | `role="alert"`; `title`, `text` (plain language, written by the caller), `still` (what still works), `onRetry` and `retryLabel`, `details` (the raw runtime message, under a closed "Details" disclosure). **Never pass `error.message` as `text`.** The Retry button is `.btn.primary` at `--hit` |
| **PanelState** | loading, error, empty, body | Built (phase 7): `panel-state.tsx` | the body of every panel in one of four states, in this order: `loading` (a named Skeleton), `error` (ErrorState with Retry; the sentence is `errorText` or `plainError(error)`, the raw message only under Details), `empty` (EmptyState), else the children. Every panel that fetches or lists wraps its body in it: [ux-states-audit.md](ux-states-audit.md) |
| **PanelLoading** | left, right | Built (phase 7): `panel-loading.tsx` | the frame and a Skeleton a lazily loaded panel shows in its place while its code downloads (`lazyPanel` in `src/app/_shell/lazy-panels.tsx`); same place as the real panel, so nothing jumps |
| **Settings** | two panes, one pane | Built (phase 7): `src/app/_shell/settings-panel.tsx` | the one list of every setting, a modal dialog: [settings.md](settings.md) |
| **Plate** | matte, raised, float, ticks | Built (Atelier): `src/core/components/ui/plate.tsx`, `.plate` in `src/app/refined.css` | a panel surface: `--panel-solid`, hairline, lit edge, a soft contact shadow, the grain; `raised` lifts it one step, `ticks` adds the eight registration marks, `float` is glass (blur and translucency, solid on Eco): only for a plate over the 3D picture. No padding or layout of its own |
| **Rule** | diamond, dot, double, plain; centre or left | Built (Atelier): `rule.tsx`, `.rule` | a divider with character; decorative (`aria-hidden`); a heading says that a section starts |
| **Eyebrow** | plain, accent | Built (Atelier): `eyebrow.tsx`, `.eyebrow` | the small-capitals label above a title or a group: `--font-label`, `--fs-xs`, `--tracking-eyebrow`; the sibling of `MonoLabel` for new code |
| **Numeral** | sm 20, md 28, lg 40 | Built (Atelier): `numeral.tsx`, `.numeral` | a reading in `--font-numeral`, tabular and lining, with a small unit; text, so a screen reader reads it as written |
| **Button** | primary (filled brass), secondary (hairline), ghost, danger, icon | Built (Atelier, phase B): `.btn`, `.icon-btn` in `src/app/globals.css` | small capitals (`--font-label`, `--fs-xs`), hairline `--r-md`, the lit top edge; `.primary` is the accent fill with `--accent-ink` text (the one main action of a view), `.ghost` has no line until touched, `.danger` is the `--bad-text` outline; 32px high, 44px on touch; a disabled button loses its text colour, not just its opacity |
| **Chip** | status (dot plus text), filter (toggle), count | Exists, several copies | never the only carrier of a state: colour plus shape or text |
| **Segmented** | 2 to 5 options | Exists: `segmented.tsx` | one control for "choose one": replaces the Layer and Show rows and the Eco to Ultra choice |
| **Switch** | default | Plan | 44 x 24 hit area minimum; label on the left |
| **Slider** | single, range | Exists | value shown; `Increase` and `Decrease` buttons on touch |
| **Select / Menu** | native on touch, popover on pointer | Plan | |
| **Tabs** | 2 to 5 | Built: `src/core/components/ui/tabs.tsx`, `tabs.css`; `.tab` in `globals.css` for hand-built rows | equal columns on a fine rule, small capitals, the selected tab in the accent with a 2px brass underline (no fill); `role=tablist` with `aria-selected`, `aria-controls`, one tab stop (roving) and Left, Right, Home, End; `tabId` and `tabPanelId` tie a tab to its `role=tabpanel`. First user: the Layers sheet (Overlay, Time, Events). No scroll fade edges yet |
| **Panel** (side) | left, right | Exists: `hud-panel.tsx` | one per edge, 400px (480 for statistics), header with title, optional subtitle, close; `role="dialog"` `aria-modal="false"`, focus moves in and returns to the opener |
| **Sheet** | bottom (portrait), side (landscape) | Exists: `sheet.tsx`, `sheet.css`, unchanged in phase 0 | states `peek` and `full` today; the third detent (half), a labelled dialog role and the shared Esc stack come with phases 1 and 6, not 2, so nothing was added here. `aria-modal="true"` below `regular` |
| **Mode bar** | regular (floating capsule), compact (full-width bottom bar) | Built: `src/app/_shell/mode-bar.tsx`, `mode-bar.css` | four labelled modes, undo and redo (regular, Plan and Furniture), the pinned tools, Tools, the Cmd K hint (regular); 56px on touch, 46px with a mouse; pins and layout rules in [tools.md](tools.md) |
| **Tools sheet** | popover (regular), bottom sheet (portrait), side sheet (landscape) | Built: `src/app/_shell/tools-sheet.tsx`, `tools-grid.tsx`, `tool-tile.tsx`, `tools-sheet.css`; tools from `src/features/tools` | search, Edit pins, Pinned, then groups of labelled tiles; one registry feeds it, the mode bar pins and the command palette (`src/app/_shell/tools.registry.ts`) |
| **Popover / Flyout** | anchored | Plan | tool groups, the Layers popover, theme menu; closes on outside press and Esc |
| **Tooltip** | pointer only | Exists: `tip-layer.tsx` | never the only label; touch uses long press for the same text |
| **Card** | room, device row, metric | Exists, several copies | one metric style: Label above, `--fs-2xl` number, unit in `--fs-sm` |
| **List row** | with leading icon, switch, trailing value | Plan | 44px, whole row is the hit area |
| **Key hint** | Cmd K, Esc | Plan | shown only with a fine pointer |

Also existing and to be extended, not replaced: the command palette (`src/features/commands/presentation/command-palette.tsx`), the theme picker (`theme-picker.tsx`), the number and step fields. The classes of the new primitives (`notice-*`, `skeleton-*`, `state-*`) are the only styling they carry; a feature never restyles them.

### Gallery

`docs/ux-prototypes/primitives.html` shows the tokens (fonts, type, space, radius, elevation, line and ornament, motion) and every primitive in every state with a theme switch (the eight themes, Atelier first), Eco and a 44px touch switch. The reference for whole screens is [ux-prototypes/luxury.html](ux-prototypes/luxury.html) ([visual-direction.md](visual-direction.md)). It is generated from the real components (a server render, so it cannot drift from the code) and links the app's own stylesheets; open it from disk. Rebuild it after changing a primitive with `node scripts/build-ui-gallery.mjs`. `test/core/components/ui/notice.test.ts` checks the roles, names and states of the five primitives.

## Icon rules

1. One library, one weight: Phosphor `regular` at `--icon` (20), `--icon-lg` (24) in the bottom bar; `fill` only for the selected state of a bar item.
2. Navigation icons always have a text label under or beside them (bottom bar, Tools sheet tiles, tool groups). An icon-only button is allowed only for a close, back, undo or redo and for toolbar buttons that sit next to a labelled group, and it carries `aria-label` and a pointer tooltip.
3. One icon, one meaning: Layers is the stack, History is the clock, Events is the list with a magnifier, Tools is the grid. No icon is reused for two features. (The old dock showed the same "sparkle" shape for Scenes and Night sky and the same "bulb" shape for Routines and Advisor, which only a tooltip told apart; the Tools sheet tiles carry a label, so the two meanings are told apart by text.)
4. Status is never icon colour alone: the status dot, shape and text pair (the colour-blind palettes already do this in the picker).
5. Device markers in the scene keep their own style (they are scene objects) but get a 44px invisible hit area on touch.

**Audit.** `docs/ux-icon-audit.md`, generated by `node scripts/arch/icon-audit.mjs --write` (a static scan with the TypeScript parser, so it is repeatable and needs no browser), lists every icon-only button, link or role=button under `src` and how it is named: 181 controls, **0 without an accessible name** (every one has an `aria-label`, or was a button of the old dock, whose `label` prop was required), 45 of them the old dock icon wall that phase 2 turned into labelled Tools tiles, 92 standard actions (close, back, step, add, delete, edit) that are fine as icons, and 44 to review for a visible label (rule 2). A `data-tip` is a hover label, not a name. Re-run it after each phase; `--count` prints the number of unnamed controls.

## Layout primitives (reuse, do not reinvent)

- **Slots** (`hud-top`, `hud-left`, `hud-right`, `hud-bottom`) stay the only way to place a floating piece; the Notices tray (`src/app/_shell/notices-tray.tsx`, [notices.md](notices.md)) is the first child of `hud-top` (no extra slot was needed).
- **Mode bar** (`src/app/_shell/mode-bar.tsx`) is the same component in all layouts: four labelled modes, the pinned tools and Tools, 56px on touch, 46px with a mouse; a floating capsule on the regular layout, the full-width bottom bar on compact layouts ([tools.md](tools.md)).
- **Sheets** replace panels below the `regular` breakpoint. A panel and a sheet are the same component with a different presentation (`presentation="panel" | "sheet"`), so a feature writes its body once.
- **Density.** `--hit` is 44px on `(pointer: coarse)` and 32px otherwise (see Tokens); it is derived, not a user setting. The `html[data-density]` attribute of the plan was not needed and was not added.

- **Glance strip** (`src/app/_shell/glance-strip.tsx` on the regular layout, `compact-strip.tsx` on the compact ones, both from `glance-parts.tsx`): the few numbers worth a look (lights, open windows, thermostat, outside, power), the calendar, the bell and the **Scene** button. The strip is `role="toolbar"` and one tab stop (`useRovingToolbar`, `src/core/hooks/use-roving-toolbar.ts`; pure rule in `roving.utils.ts`): Left, Right, Home and End move inside it. Use the hook for any new row of buttons that sits before the mode bar.
- **Scene popover** (`src/app/_shell/scene-popover.tsx`): sky, time, weather, season, surroundings, cut-away, tidy labels, cinema, levels shown and the compass. A popover under the strip on the regular layout, a `HudPanel` sheet with a half and a full detent on compact layouts (`detents={['half','full']}`). Opened by the strip button, Tools Explore and the palette; `useChromeUi.scene`.
- **House now card** is on demand (the strip's outside and power numbers) and pinned only from 1600 px (`useWideScreen`); calendar card likewise.
- **Scene last in the DOM**: the scene's markers follow the strip, the mode bar and the panels in the tab order; stacking comes from z-index.

### The shell chrome (phase B)

The chrome follows the prototype (`docs/ux-prototypes/luxury.html`) with restraint: a plate is `.hud` (hairline, lit top edge, `--lift-1`), never a box with brackets; the brackets class is gone from the strip, the mode bar, the rails, the flyouts, the compass and the popovers (ticks are for the dialog and the Settings sheet).

- **Glance strip** (`glance-strip.css`): a row of instruments, a small-capitals label over a numeral in `--font-numeral`, a hairline between the groups (`--rule`), units set small (`.t-unit`). The row is `--strip-row` (46px, `layers.css`) high and `--hud-top-stack` (the first y under it) follows it. The Climate chip hides its thermometer on the regular layout (the label names it) and shows it on the compact strip. An open window is a quiet terracotta outline with the same compositor pulse as before (off on Eco).
- **Brand corner**: the mark, the name (`--font-brand`), the plan chip and the link dot are one plate, as high as the strip. In Atelier the mark is a still ring and dot; the older themes keep the turning reactor.
- **Mode bar and tool rail**: names in `--font-label` small capitals; the mode in force is the brass colour and a fine brass line (under the name on the capsule, over it on the compact bar, at the left edge on the rail), not a filled block. The context bar's primary action is the one filled brass button of the chrome (`--accent`, text `--accent-ink`).
- **Rooms rail**: one plate of ruled rows, the room as it is written in the UI face, its light ticks (`.bars`) and count (`--font-numeral`) under it, the room in view marked by a brass line at the edge. The in-scene chips, rings and badges (`.chip`, `.ring`, `.badge`) sit on `--scene-text-bg` with a hairline, no blur and no glow; the leader line is a hairline.
- **Sheets and popovers**: Tools, Scene and the compact sheets share `.csheet-head`: an `Eyebrow` over a serif name (`.csheet-title`, `.csheet-name`) with an engraved double rule. They are matte (`--sheet-fill`, opaque in Atelier) and enter with `soft-rise`. Tools tiles are hairline cells, the groups small capitals with a rule that runs on; a pinned tool carries a small diamond.
- **Tray**: the row look (coloured edge, kind label, serif title) is the Notice component's; `notices-tray.css` only places it.

### Editors, Settings and the walk HUD (phase B)

The plan and furniture editors (`src/features/plan-editor`, `plans`, `catalog`, `appliances`, `cars`, `vegetation`, `polyhaven`, `trace`, `floor-import`), the Settings dialog and the walk HUD follow the same rules as the shared panels, with no private styling system:

- **Type**: no `var(--mono)` left in these folders. Small-capitals labels, tabs and button captions use `--font-label` with `--tracking-caps` or `--tracking-eyebrow`; readouts the same face with tabular lining figures; entity ids, file names and key hints `--font-data`; hints and descriptions are sentence-case running text in `--font-ui`; panel and section names `--font-title` from 17 px up (the walk HUD room name, the walk help, the 3D status card, the Settings head). Nothing is below `--fs-xs`.
- **Line**: groups are a rule and space, not a box. List rows are ruled lines (`--rule-soft`, no outer box: Saved versions and Files in Data and backups, the room items list, the Settings summary); a selected row or tile takes a brass edge (an inset 2 px on a row, a `--accent` hairline on a tile), never a filled block. A warning or error that used to be a bordered box is a notice: a 2 px coloured left edge on a faint tint of its severity.
- **Settings** (`settings-panel.tsx`): the head is an `Eyebrow` ("Preferences") over the serif name with an engraved double rule (`.set-head`, `.set-heading`, `.set-name`); the section list is separated from the section by a vertical hairline; each setting title (`.disp-h`) is a small-caps label over a hairline. The Graphics tiers and the Data forms use the same classes as before with hairline boxes and the brass edge for the chosen one.
- **Walk HUD**: buttons and chips are hairline small capitals, Exit and the pressed state use the brass hairline; the stick and the jump button are one hairline ring.
- **Left plain on purpose**: the lettering inside the drawn plan (room names, dimensions, level marks, snap tags) stays Geist Mono (`MONO` in `plan-style.utils.ts`, `dimensions.tsx`, `hallway-mark.tsx`): it is a technical drawing, and `--font-data` is its face.
- **Glass**: the in-scene markers and chips (`.dc-cluster`, `.chip-dev`, the level chip, wash badges) use `--elev-blur`, so Eco makes them solid; the cluster marker lost its own blur and glow.

### Panels and shared controls (phase B)

The panels everyone opens (Statistics, Energy, Climate, Scenes, Inbox, Calendar, Devices, the entity browser, Map, Surroundings, Share, Twin, the small ones) take their look from shared classes in `src/app/globals.css` and `src/core/components/ui`, and style only what is specific to the feature on top:

- **Panel head** (`.hud-head`, `HudPanel`): the name in the display serif (`--font-title`, `--fs-lg` times `--title-k`), a double rule under it (a `--rule` line and the fainter `--rule-soft` line 4px below), the note (`.hud-meta`) in quiet small capitals on the right, the close `.icon-btn`. `.hud-name` is the same serif name for a card with its own head.
- **Section heading** `.sec-h`: a small-capitals `.label` followed by a hairline, for the groups inside a panel.
- **Controls**: `.seg` is a sunken hairline track, the chosen option raised (`--panel-2`) with a brass ring and the lit edge; `.eb-chip` and `.preset` are hairline small-capitals chips, selected in brass; `.field input`, `.search` and selects are sunken hairline fields at `--fs-field` (12px in the older themes, 14px in Atelier); `.rng` is a 2px rule with a ring thumb (the focus ring goes round the thumb); `.kbd` is a hairline key cap in `--font-data`; `.tip-pop` a matte plate with a hairline; `.card` a hairline tile, no corner brackets (ticks are for a dialog or a sheet).
- **Notice** (`notice.css`): a hairline plate with a short 2px coloured edge (the severity), a small-capitals kind label (`.notice-kind`: Notice, Done, Warning, Critical; rows only, not banners) above the title in the display face; a critical row has the full-height 3px edge and a faint tint. The icon, the word and the colour all say it.
- **Command palette** (`palette.css`): a matte plate, a ruled search line in the UI sans at `--fs-lg`, grouped rows with a brass left edge for the selection, a ruled footer in small capitals.
- **Rows and numbers**: list rows are ruled lines (`border-bottom: 1px solid var(--rule-soft)`, none on the last), not cards; readings are tabular lining figures, the one reading a panel is about in `--font-numeral` with the unit small; entity ids are `--font-data`; chart axes `--text-dim` in `--font-ui` at `--fs-xs`, grid `--rule-soft`, series `--data` (status tokens only where colour carries meaning), no glow.
- **Type**: the panels have no `var(--mono)` left. Buttons, tabs, chips, labels and small readouts use `--font-label` (Geist Mono in the older themes, the spaced UI sans in Atelier), and letter-spacing on capitals is written `calc(0.12em * var(--track-k))` so each face gets its own tracking.

### Surfaces outside the app shell (phase B)

The wall display and the screensaver, the guest pages, the 404 page, the mobile dashboards' stylesheets, the app icon and the native Lovelace cards.

- **Wall display and screensaver** (`src/app/_shell/wall-display.css`, `src/features/wall-display/presentation/screensaver.css`): dark in every theme, so their colours are not theme tokens but the Atelier dark palette frozen in `src/app/theme-wall.css` (`--wall-ink`, `--wall-text`, `--wall-text-2`, `--wall-dim`, `--wall-brass`, `--wall-line`, the alert colours; contrast in the file header). The clock is the one large serif numeral (`--font-numeral`, tabular lining figures, sized with `vmin` and capped), the date a small-capitals caption between two brass hairlines, the House slide title a serif name over an engraved double rule, a room caption a matte strip with a brass hairline on its top edge and the room name in the serif. The screensaver face moves a few pixels every minute (`pixelShift`, the same table as the wall display) so its fixed letters and rules never burn in. Nothing animates except the opacity fades that were there.
- **Guest pages** (`guest.css`): the PIN, "link does not work" and error cards are a `Plate` with registration ticks, `Eyebrow` "Doshy", a serif title and a double `Rule` (`GuestHead`); over the shared home the bar has the serif wordmark and name, the chosen room is told by a brass underline, and the link manager (Share dialog) is ruled rows with a brass edge on a new link. On a phone the bar wraps so the plan's name keeps its own line.
- **404** (`src/app/not-found.tsx`): the same plate, in the theme in force. The crash screen is `GlNotice` (scene3d presentation).
- **Mobile dashboards**: tokens only (`--mono` replaced by `--font-label` for labels and `--font-data` for numbers and hex fields); the viewer's own look system (`--ml-*`) is untouched, and the new **Atelier** look preset (warm ink, parchment, brass, matte solid cards, radius 8) is its thirteenth preset and the default of the Lovelace cards ([lovelace-cards.md](lovelace-cards.md)); mobile dashboards keep Aurora as their default.
- **Icons and colours of the installed app**: `scripts/make-icons.mjs` draws the mark (a brass house inside a dial ring with twelve ticks, on warm ink) from one list of shapes and writes `public/icon.svg`, the 192 and 512 icons, the maskable 512 (mark at 78 percent, inside the 80 percent safe zone), the Apple touch icon and the Home Assistant brand images (`doshy/`, `custom_components/doshy/brand/`). `theme_color` and `background_color` of both manifests and the `themeColor` of the layout are the Atelier ink `#15130f`; the theme in force sets the meta tag at run time (`theme-apply.utils.ts`).

## Governance

- **The CSS ratchet**, `scripts/arch/check-css.mjs` (part of `npm test`, fast, tests in `scripts/arch/check-css.test.mjs`), counts what the tokens replace over every `src/**/*.css`, compares with the committed baseline `scripts/arch/css-ratchet.json` and **fails when a count goes up**. When one goes down it passes and says so; `node scripts/arch/check-css.mjs --update` writes the lower numbers (it never raises one: raising is a decision, edit the JSON and say why in the commit). `--files <metric>` lists where a count lives. The metrics: `fontSizePx` (`font-size` with a number), `fontShorthandPx` (`font:` with a numeric size, which the audit did not count but which hides as many sizes), `radiusValues` (distinct numeric `border-radius` values, any corner), `radiusPx` (declarations), `zIndexNumeric` (a number, not `var(--z-*)`) and `hexLiterals` (hex colours outside `theme-*.css` and `design-tokens.css`; read from declaration values only, so an id selector or `url(#x)` is not counted). New CSS uses the variables; old CSS migrates feature by feature, so the numbers fall without a flag day. The plan's targets: down by a third after phase 4, by two thirds after phase 7.
- **`monoToken`**, the seventh ratchet line, counts any use or definition of the retired `--mono` custom property and has the baseline 0: a stylesheet that writes `var(--mono)` again fails `npm test`. Write `--font-label` (labels, buttons, tabs), `--font-data` (identifiers) or `--font-ui` (text).
- `npm test` keeps the contrast test; the `--scene-text-bg` pair (neutral text on the backing, all themes and status palettes) is in it.
- The icon audit (Icon rules) is a report, not a gate: its number is 0 unnamed today; if it goes up, fix the control.
- The prototype (`docs/ux-prototypes/index.html`) is the visual reference for the screens, the gallery (`docs/ux-prototypes/primitives.html`) for the components. Both read the real stylesheets.
- Docs: this page is the reference for what is built and is linked from [themes.md](themes.md) and [small-screens.md](small-screens.md); each phase moves its rows from Plan to Built.
