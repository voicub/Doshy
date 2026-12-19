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
| `--mono`, `--sans` | the older names: `--sans` is `--font-ui`; `--mono` is `--font-data` and **in Atelier `--font-ui`** | about 460 older rules say `--mono` for "labels and readouts"; phase B migrates them to the role tokens, then `--mono` goes |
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
| **Button** | primary (accent fill), secondary (border), ghost, danger, icon, icon with label | Exists: `.btn`, `.icon-btn` in `src/app/globals.css` | min height `--hit` (the old `.btn` is 32px fixed and 10.5px type: migrate it with the type tokens); label always visible in nav surfaces; loading shows a spinner and keeps width |
| **Chip** | status (dot plus text), filter (toggle), count | Exists, several copies | never the only carrier of a state: colour plus shape or text |
| **Segmented** | 2 to 5 options | Exists: `segmented.tsx` | one control for "choose one": replaces the Layer and Show rows and the Eco to Ultra choice |
| **Switch** | default | Plan | 44 x 24 hit area minimum; label on the left |
| **Slider** | single, range | Exists | value shown; `Increase` and `Decrease` buttons on touch |
| **Select / Menu** | native on touch, popover on pointer | Plan | |
| **Tabs** | 2 to 5 | Built: `src/core/components/ui/tabs.tsx`, `tabs.css` | equal columns, the selected tab underlined in the accent; `role=tablist` with `aria-selected`, `aria-controls`, one tab stop (roving) and Left, Right, Home, End; `tabId` and `tabPanelId` tie a tab to its `role=tabpanel`. First user: the Layers sheet (Overlay, Time, Events). No scroll fade edges yet |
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

## Governance

- **The CSS ratchet**, `scripts/arch/check-css.mjs` (part of `npm test`, fast, tests in `scripts/arch/check-css.test.mjs`), counts what the tokens replace over every `src/**/*.css`, compares with the committed baseline `scripts/arch/css-ratchet.json` and **fails when a count goes up**. When one goes down it passes and says so; `node scripts/arch/check-css.mjs --update` writes the lower numbers (it never raises one: raising is a decision, edit the JSON and say why in the commit). `--files <metric>` lists where a count lives. The metrics: `fontSizePx` (`font-size` with a number), `fontShorthandPx` (`font:` with a numeric size, which the audit did not count but which hides as many sizes), `radiusValues` (distinct numeric `border-radius` values, any corner), `radiusPx` (declarations), `zIndexNumeric` (a number, not `var(--z-*)`) and `hexLiterals` (hex colours outside `theme-*.css` and `design-tokens.css`; read from declaration values only, so an id selector or `url(#x)` is not counted). New CSS uses the variables; old CSS migrates feature by feature, so the numbers fall without a flag day. The plan's targets: down by a third after phase 4, by two thirds after phase 7.
- `npm test` keeps the contrast test; the `--scene-text-bg` pair (neutral text on the backing, all themes and status palettes) is in it.
- The icon audit (Icon rules) is a report, not a gate: its number is 0 unnamed today; if it goes up, fix the control.
- The prototype (`docs/ux-prototypes/index.html`) is the visual reference for the screens, the gallery (`docs/ux-prototypes/primitives.html`) for the components. Both read the real stylesheets.
- Docs: this page is the reference for what is built and is linked from [themes.md](themes.md) and [small-screens.md](small-screens.md); each phase moves its rows from Plan to Built.
