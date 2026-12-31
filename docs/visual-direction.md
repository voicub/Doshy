# Visual direction: Atelier

Status: **phase A and phase B built** (A: fonts, tokens, the Atelier themes, four primitives, the shared stylesheets; B: every surface brought to the prototype, `--mono` retired; what shipped, what deviates and what is plain on purpose is in "Phase B: what shipped" below). The reference for the screens is the prototype [ux-prototypes/luxury.html](ux-prototypes/luxury.html) (static, opens from disk, reads the real token files); the reference for the components is [ux-prototypes/primitives.html](ux-prototypes/primitives.html). The as-built token tables are in [design-system.md](design-system.md) and the colour system in [themes.md](themes.md); this page is the idea behind them and the rules to design with.

## The idea

The owner asked for an interface that is "more elegant, refined", that gives "the impression of luxury but without exaggerating it", and that combines "modern technology with the refinement of old times". Read as art direction: **quiet luxury**, a fine hotel, an old observatory, a master watchmaker's bench seen through a modern instrument panel. Restraint, proportion and craft instead of ornament; patina and warmth instead of gloss; precise detail (a hairline, a tick, a numeral set properly) instead of decoration. The technology stays as it is, live data, the 3D house, glass depth where it earns it, but it is dressed like an instrument and not like a game HUD: warm ink and parchment instead of cyan on black, one brass accent, a serif for the moments that deserve character, spaced capitals for labels. It must stay fast on a Raspberry Pi and legible at a glance across a room, so every flourish below is either free (a colour, a font, a hairline) or switched off on Eco.

## Moodboard in words

- **Materials.** Blackened brass and warm graphite; aged vellum and ledger paper; watch-dial enamel; engraved steel plates with a lit top edge; linen-bound books; the spaced capitals of hotel signage and instrument dials. Never wood grain, leather stitching, screws or glass bevels: the references are felt, not drawn.
- **Light.** One warm lamp from above. It catches the top edge of every plate (a 1 px inner highlight) and falls away in two soft layers of shadow, a close contact shadow and a wide ambient one. Cool daylight is the second light: it is the colour of data (a slate blue), so a reading always looks like it comes from outside the room.
- **Proportion.** A 4 px grid, small radii (2, 4, 8 px; a full pill only where the shape means something, a switch or a count), a type scale that steps by about one fifth (11, 12, 14, 16, 20, 28, 40), generous space around few elements, hairlines instead of boxes. Capitals are small and spaced; numbers are large and quiet.
- **Patina.** Brass is used the way a real one is: at the edges and on what is touched most (the selected tab, the focus ring, the one ornament), never as a fill. A faint paper grain on the panels, only where there is room to afford it.

## Principles

1. **Restraint.** One accent metal, one cool data colour, status colours desaturated but unmistakable. If two things are emphasised, neither is.
2. **Proportion over decoration.** Spacing and type scale do the elegance; ornament is a hairline, a tick, a diamond.
3. **Hairlines instead of boxes.** Structure comes from 1 px rules and the lit edge, not from fills and heavy borders. Group with space and a rule before reaching for a card.
4. **Warmth.** Neutrals lean to parchment and ink, never to blue-grey. Whites are ivory, blacks are warm.
5. **Craft details.** Tabular lining numerals for every reading; small capitals with real letter-spacing; registration ticks at the corner of the one plate that matters; a double rule under a title that is a heading.
6. **Calm motion.** Things arrive with a slow ease-out and a small soft rise, and leave faster. Nothing bounces, nothing loops except the scene, nothing moves more than a few pixels.
7. **Technology stays honest.** Live data is always the loudest thing on screen; glass is only on what floats over the 3D picture; every effect has an Eco fallback that costs nothing.
8. **The voice is quiet too.** See "Sound of copy".

## What we keep, and what changes

| Keep | Why |
|---|---|
| The isometric HUD identity: hairline panels, corner brackets, the rooms rail, the mode bar, the glance strip | It is the product's shape; the brackets only get quieter (`--bracket`, 60 % brass) |
| Quality tiers and every Eco rule (no blur, no endless pulses, no per-frame cost) | The direction is built on them: grain and soft shadows are Eco-aware by token |
| The six themes (Neon, Blueprint, Daylight, Amber, Graphite, High contrast) and Auto | Saved choices keep loading; they take the new type, radius, line and shadow tokens automatically |
| The three colour-blind status palettes and the accent picker | They apply to Atelier like to every theme and pass the same tests |
| Geist Sans and Geist Mono | Already shipped and cached; the sans is the UI face, the mono stays for identifiers |
| Phosphor, `regular` weight | Its drawing is already a fine line (see "Iconography") |

| Changes | From, to |
|---|---|
| Default theme | Neon, to **Atelier** (warm ink, parchment, brass); **Atelier Light** is its twin |
| Colour | cyan on blue-black, to brass on warm ink, with slate blue for data |
| Type | mono capitals everywhere, to a serif for titles and big numerals, spaced sans capitals for labels, tabular lining figures |
| Shape | radii 4, 8, 14, to 2, 4, 8; soft layered shadows and a lit top edge instead of flat blur |
| Depth | translucent glass panels (55 %), to matte plates with 94 to 100 % fills; glass only on floating overlays at Balanced and up |
| Motion | 120, 200, 320 ms with a quick ease, to 140, 240, 380 ms with a long soft settle and a 6 px rise |

## Three directions, and the recommendation

- **A. Vellum and Ink** (paper first). Light parchment by default, a fully serif interface, engraved line art, almost no colour. Beautiful in a bright room, but the 7 inch wall display lives in a dark hall at night, and a serif UI at 11 to 12 px on a 133 ppi panel breaks up (thin strokes, small x-height). Rejected as the default; its good half survives as Atelier Light.
- **B. Smoked Glass** (modern automotive luxury). Black glass, thin white sans, one warm light, blur and glow everywhere. It is the safest "premium" look and the easiest to build, but it is the generic one, it says nothing about craft or old times, and blur and glow are exactly what a Raspberry Pi cannot afford. Rejected.
- **C. Brass and Walnut** (skeuomorphic craft). Wood, leather, brushed metal, bezels. It would read as luxury at a glance and as kitsch within a week; the textures are heavy images, they age badly and they fight the 3D picture. Rejected.
- **D. Atelier (recommended, built).** Warm ink panels, parchment text, one brass accent, a serif for character and sans capitals for labels, hairlines and a lit edge for structure, an optional grain. It is the only one of the four that satisfies all three constraints at once: it feels like a fine instrument (the brief), it costs almost nothing at runtime (one 51 KB font, tokens, a static 160 px tile), and it degrades cleanly to Eco (flat plates, no grain, no motion) without looking broken.

## Colour

Atelier is a theme pair: `atelier` (dark) and `atelier-light`. Auto follows the system (light gives Atelier Light, dark gives Atelier, more contrast gives High contrast). All colours are in `src/app/theme-tokens.css`; both themes define every token, pass `test/app/theme-tokens.test.ts` for the three status palettes, and every accent preset is still readable on both.

| Role | Atelier (dark) | Atelier Light | Notes |
|---|---|---|---|
| Page `--bg` | `#15130f` | `#f0eadd` | warm ink; vellum |
| Panel `--panel-solid` | `#1a1713` | `#faf6ee` | matte plates |
| Raised `--bg-elev`, card `--panel-2` | `#1c1915`, `#221e19` | `#eae3d4`, `#f5f0e5` | one step up |
| Text `--text` | `#efe8da` | `#211b13` | parchment; ink |
| Accent metal `--accent` | `#d6b87c` champagne brass | `#6f4c12` bronze | the only metal |
| Data `--data` | `#84b1cb` slate blue | `#2a5f80` | charts, sparklines, readings |
| Status ok / warn / bad / info | `#7fbf99` sage, `#e3a14a` amber, `#e1735f` terracotta, `#9bb9d1` | `#1f6b45`, `#8a5a00`, `#a82f1f`, `#2f5a76` | desaturated, always with an icon or text |
| Hairline `--border` | parchment at 16 % | ink at 16 % | strong edge at 50 and 60 % |

Contrast (WCAG 2.x), worst case over the five surfaces, the 94 % panel and the 55 % glass, standard palette: dark text 13.6:1, `--text-2` 10.6, `--text-3` 7.8, `--text-dim` 6.2, accent 8.7, data 7.2, status text 7.7 (ok), 8.5 (warn), 7.2 (bad), 7.6 (info); placeholders 3.2 (3:1 required); strong border 4.1; focus ring 11.6; ink on the brass fill 9.5. Light: text 13.0, 9.9, 7.2, 6.2, accent 5.9, data 5.2, status text 4.9, 5.4, 5.2, 6.0; strong border 3.9; focus 7.5. The red-green and blue-yellow palettes: dark 6.2 to 13.2, light 4.5 to 5.7. Brass is used as an edge, a line, a selected underline and text of a label, never as a large fill, so it stays an accent. Brass warm (`#d6b87c`) and the warning amber (`#e3a14a`) differ in saturation and lightness and always differ in shape (icon) and wording; the colour-blind palettes move warning to yellow.

## Typography

| Role | Face | Where | Token |
|---|---|---|---|
| Display serif | **Newsreader** (Production Type, OFL), 400 to 600, optical size fixed at 24 | the wordmark, panel and dialog names, empty and error titles, the strip's readings, big numerals | `--font-display`, role tokens `--font-title`, `--font-numeral`, `--font-brand` |
| UI sans | **Geist Sans** (Vercel, OFL), unchanged | text, buttons, rows, and (Atelier) the small capitals | `--font-ui`, `--font-label` |
| Data | **Geist Mono**, unchanged | identifiers, entity ids, code, key hints | `--font-data` |

**Why Newsreader.** Candidates were set side by side on a warm ink panel at 11, 14, 20, 28 and 40 px with Romanian text and numerals (`ă â î ș ț`, `21.5° 08:47`): Cormorant Garamond (elegant, but old-style figures by default, thin hairlines that disappear at 20 px on a 133 ppi panel, no `lnum` need but a very small x-height), Fraunces (soft and quirky, no tabular figures), Instrument Serif (condensed, one weight, no tabular figures), EB Garamond (lining by default and `tnum`, but a bookish colour next to Geist), and Newsreader. Newsreader has `tnum` and lining figures, a sturdy drawing that holds from 17 to 40 px, a warm colour, and a free 400 to 600 weight axis; it was designed for reading, so it is the one that survives the 7 inch panel. Cormorant stays an option for a future display-only wordmark.

**Sizes and numerals.** Serif only from 17 px up; below that the sans does the work. A serif of the same nominal size reads smaller than Geist, so the tokens that move to it scale it: `--title-k` (1.2 in Atelier) for titles and `--numeral-k` (1.25) for figures, 1 in the older themes. The type scale keeps its steps and gains `--fs-3xl` (40 px, a hero reading). Figures are always tabular and lining (`font-variant-numeric: tabular-nums lining-nums`, set on the body in Atelier), so a clock or a temperature never jitters or sinks. Small capitals are the UI sans in uppercase, 11 to 12 px, weight 500, letter-spacing 0.12 to 0.16 em (`.eyebrow`, `--tracking-eyebrow`); Newsreader has no small-cap feature, so none is faked.

**The `--mono` name (retired).** Phase A pointed the old `--mono` name at the UI sans in Atelier so every label and number moved to spaced sans capitals and tabular figures without a per-surface edit. Phase B migrated every rule to the role tokens (`--font-label`, `--font-numeral`, `--font-data`, `--font-ui`) and removed the name: nothing defines or uses it, and the CSS ratchet metric `monoToken` (baseline 0, `scripts/arch/check-css.mjs`) fails `npm test` if it comes back.

**Weight and loading.** Added: **one file, `newsreader-subset.woff2`, 51,216 bytes (50.0 KB)**, about 42 % of the 120 KB allowance; Geist Sans (69 KB) and Geist Mono (71 KB) are unchanged. The subset covers Basic Latin, Latin-1, Latin Extended-A, the Romanian comma-below letters and a-breve, punctuation, quotes, the euro and minus signs, with `tnum`, `pnum`, `liga`, `kern`, `case`, `locl`; a letter outside it falls back to the system serif. It is loaded in `src/app/layout.tsx` with `next/font/local` (the way Geist is loaded): self-hosted under `/_next/static/media`, `font-display: swap`, a size-adjusted serif fallback (no jump when it arrives), and preloaded because the first screen already uses it (the wordmark, the strip numerals). The offline worker caches `/_next/static/` cache-first and its install step reads the preload links of the page, so the font is available offline from the second visit (verified, see the numbers in [performance-load.md](performance-load.md)). Provenance, licence and the exact subset command are in `public/fonts/LICENSES.md`. Geist is OFL too; nothing is loaded from a CDN.

## Shape and line

- **Radius scale** `--r-sm` 2, `--r-md` 4, `--r-lg` 8, `--r-pill` 999 (the older scale was 4, 8, 14). The legacy `--r` is 2 px (3 px in Atelier) for the bracketed HUD frame.
- **Hairline** `--hairline` = 1 px `--border`, with **the lit edge** `--hl` (an inset 1 px top highlight of the warm-white `--hl-rgb`) on every plate. The border is the structure; the highlight is the craft.
- **Engraved rules.** `--rule` and `--rule-soft` draw a line and the fainter one under it (`.rule.is-double`), the way a ruled border is cut into a plate; a diamond (`--orn-size` 7 px) or a dot marks the middle of a divider.
- **Registration ticks.** `.plate.has-ticks` draws the eight 1 px corner marks of an instrument plate (`--tick`, 8 px long, inset 4 px), a quiet nod to drawings and dials. Use them on the one plate that is the subject of the screen, not on every card. The older `.brackets` take the same colour (`--bracket`).
- **Focus** stays two pixels, in the focus colour (brass), with a soft 5 px halo (`--focus-halo`): 11.6:1 on dark, 7.5:1 on light, a 2 px width on both.

## Surface and depth

- **Matte first.** Plates are solid (`--panel-solid`), sheets and dialogs `--sheet-fill` (opaque in Atelier). Fills over the 3D picture use `--elev-fill` (94 %) so text stays readable over a white wall (the contrast test proves it for every theme).
- **Glass only on floating overlays**, at Balanced and up: `--elev-blur` and `--elev-fill`; Eco and `prefers-reduced-transparency` make them solid and unblurred in one place (`design-tokens.css`).
- **Soft layered shadows**, `--lift-1` to `--lift-3`, and the elevations `--elev-1` to `--elev-3` built from them (ring, lit edge, shadows). On Eco the large soft shadows are dropped and only the ring, the edge and a small contact shadow remain (the next costliest raster after blur).
- **Paper grain** `--paper`: a 160 px SVG noise tile (feTurbulence, about 4 % alpha, warm white on dark, warm ink on light) as the `background-image` of a plate, a sheet or a `.hud` panel. It is a static background of the panel itself, so it is rasterised once with the panel and never repainted on its own; it is `none` on Eco, in the older themes and wherever a surface does not ask for it. It is the one decoration whose absence nobody notices, by design.

## Iconography

Phosphor stays, `regular` weight at `--icon` (20 px) and `--icon-lg` (24 px in the bar). Regular is drawn at 16/256 of the size, about 1.25 px at 20 px: already a fine line, and the production build removes the `thin` and `light` weights to save bytes ([performance-load.md](performance-load.md)), so no lighter weight is available and none is needed. Rules: one weight, round caps and joins (as drawn); `fill` only for the selected state of a bar item; never `bold`; icons are `currentColor` and take the text colour of the row. A thin stroke width can not be tuned in CSS (the icons are filled paths), so a custom SVG icon (the prototype's sprite is 1.5 px stroke at 24) must be drawn at 1.25 to 1.5 px to sit beside them. The ornaments (diamond, dot, ticks, double rule) are CSS, not SVG: no glyph set is needed and nothing is downloaded.

## Motion

| Token | Value | Use |
|---|---|---|
| `--dur-1` | 140 ms | press, hover, colour changes |
| `--dur-2` | 240 ms | panel, chip, popover enter |
| `--dur-3` | 380 ms | sheet, mode change |
| `--ease-out` | `cubic-bezier(0.16, 1, 0.3, 1)` | everything that enters: a long soft settle |
| `--ease-soft` | `cubic-bezier(0.33, 0, 0.2, 1)` | changes in place (colour, opacity, size) |
| `--ease-in` | `cubic-bezier(0.4, 0, 1, 1)` | everything that leaves, with `--dur-1` |
| `--rise` | 6 px | the distance a thing travels in (`@keyframes soft-rise`, `.rise-in`) |

A thing enters with a fade and a soft rise of a few pixels and leaves quickly; it never slides across the screen, never overshoots, never bounces. Nothing loops except the scene (the older decorative loops, the reactor and the heating glow, stay as they are and stop on Eco). Eco, the screensaver and `prefers-reduced-motion` set the three durations to zero in one rule, so a component that writes `transition: ... var(--dur-1)` needs nothing of its own.

## Sound of copy

Calm, precise, a little formal. Sentences, not slogans: "Heating to 20.0 degrees." not "Warming up!". No exclamation marks, no emoji, no jokes, no urgency words except for the one critical notice. Say what happened and what can be done, in that order, in the second person only when an action is asked: "The history service did not answer. Live values still update." Names are plain: Living room, not LIVING ROOM (capitals are a style of the label, not the word). Units are small and spaced (21.5 C, 1.84 kW), times are 24-hour, dates are written as the person reads them. Errors carry a plain cause and one way forward; the raw message stays under Details. Titles are nouns ("Appearance", "Scenes"), buttons are verbs ("Open", "Retry").

## Built, and what is left

Phase A (this page) built the foundation and made it the default, so no screen is half-styled; the shared stylesheets carry the look and each surface inherits it.

- **Fonts and tokens**: Newsreader (self-hosted, `public/fonts/`, `src/app/layout.tsx`), the font, type, radius, line, elevation, motion, ornament and grain tokens in `src/app/design-tokens.css`.
- **Themes**: `atelier` and `atelier-light` in `src/app/theme-tokens.css` and `src/core/lib/theme.utils.ts`, the `--data` and `--hl-rgb` tokens for every theme, Atelier the default (`DEFAULT_THEME`; a saved choice always wins, see [themes.md](themes.md)).
- **Primitives** in `src/core/components/ui/`: `Plate`, `Rule`, `Eyebrow`, `Numeral`, with the classes in `src/app/refined.css` and the gallery [ux-prototypes/primitives.html](ux-prototypes/primitives.html).
- **Shared stylesheets changed**: `src/app/globals.css` (root tokens moved out, the focus halo, `.hud` fill, grain and shadow, brackets, `.hud-name`), `src/app/design-tokens.css`, `src/app/theme-tokens.css`, `src/app/refined.css` (new), `src/app/_shell/brand.css` and `boot-splash.css` (the wordmark), `src/app/_shell/glance-strip.css` (strip numerals), `src/app/_shell/tools-sheet.css` and `src/core/components/ui/palette.css` (matte fill), `src/core/components/ui/state.css` and `src/app/_shell/settings-panel.css` (serif titles).

The prototype goes further than the foundation does, on purpose, and is the target for phase B: the glance strip as a row of instruments (a small-caps label over a serif numeral, a hairline between groups, the unit set small), a filled bronze or brass primary button, panel titles as an eyebrow over a serif name with a double rule under them, plates with registration ticks only on the dialog and the sheet, a notice with a coloured left edge and a label in small capitals. Its accent presets (Verdigris, Rosewood, Slate, Ivory) are prototype values, not tokens, and their contrast is not checked. Open it with a hash such as `luxury.html#desktop/atelier/tools`, `#pi/atelier-light/panel/eco,touch` (device phone, pi or desktop; theme atelier, atelier-light, neon or daylight; scene live, tools, layers, panel, palette, settings, notices, empty or components; flags eco, touch, mouse, redgreen, blueyellow).

Phase B did what that paragraph describes, surface by surface; the account is below. The 3D scene and its lighting stay out of scope for this direction.

## Phase B: what shipped

- **Chrome**: the glance strip as a row of instruments (small-caps label over a serif numeral, hairlines between groups, small units), the mode bar with the mode in force marked by a fine brass line, the tool rail, rooms rail and in-scene chips as quiet plates, Tools, Layers and Scene as matte sheets with an eyebrow over a serif name and a double rule, notices with a coloured edge and a small-caps kind label, the wordmark and the boot splash.
- **Panels**: the shared head (serif name, double rule), ruled list rows instead of cards, tabular numerals, hairline fields, segmented controls, chips and tabs with a brass edge for the chosen one, the palette, the empty, error and loading states. About 460 `var(--mono)` rules moved to the role tokens.
- **Editors and Settings**: inspector, catalog, plans, appliances, cars, vegetation, Poly Haven, trace, floor import, the walk HUD and the Settings dialog follow the same rules; the lettering inside the drawn plan stays Geist Mono on purpose (a technical drawing).
- **Surfaces**: the wall display and screensaver (a large serif clock on a frozen dark palette, `theme-wall.css`), guest pages and the 404 page as a ticked plate, mobile dashboards tokens only, the Atelier look preset for the native Lovelace cards, the app icon and the manifest colours (`scripts/make-icons.mjs`).
- **Verification fixes** (PolishVerify): Eco now really removes backdrop blur (the paired `-webkit-` and plain declarations compiled to the prefixed one only, so the palette scrim kept `blur(5px)` on Eco); the palette keeps a command's name when its hint is long (it vanished on a phone); the phone mode bar fits "Furniture"; the compact strip keeps the outside and inside readings (the open-windows chip took their room); the people tag in the 3D view reads on pale themes; the theme picker labels are 11 px.
- **Deviations**: the CSS budget was raised on purpose (see [performance-load.md](performance-load.md)); no new font file; registration ticks only on the dialog, the sheet and the guest and 404 plates.
- **Left plain on purpose**: the drawn plan lettering, the in-scene device rings (32 px markers with a padded hit area), the 3D content, and the old themes' mono labels (they keep Geist Mono as before).
- **Known and not fixed**: on a phone the notices chip sits over the walk minimap; the Statistics row label "Humidity" is cut at 390 px; Statistics charts were not captured with data (no history fixture for the plan's sensors), only their empty states.

## Light

Light you can see in the air, in two layers (`knobs().volumetric`, Graphics > **Volumetric light**, README "Volumetric light"). Off at Eco; **Simple** (cheap) at Light and Balanced; **Full** at Detailed and Ultra. Nothing here is a real light, a shadow or a post pass of its own: every volume is one or two additive meshes (an opening: the prism and the floor patch; a lamp: the cone and the halo) with no depth write, drawn only while they have something to show.

- **Sun shafts** (`src/features/daylight/presentation/shafts.tsx`, pure geometry in `src/features/daylight/domain/sun-shaft.utils.ts`). Each glazed window and door holds a light prism: the glass rectangle swept along the sun's real direction (`live.sunDir`, rotated into the opening's own frame from its world matrix) down to the floor, or to the next wall of the storey (a 2D ray against the wall centre lines, at most 6 m). The prism is rebuilt only when the sun's direction changes by a thirty-second (16 vertices, no allocation per frame). A sunlit patch lands on the floor as a parallelogram that slants with the sun. When the sun is behind the glass or grazing it there is no shaft, and the shaft fades in over the first 17 degrees of incidence, so it never pops. The shader (`sun-shaft-material.utils.ts`) is one program for every opening: each face is lit by how squarely it faces the eye (soft silhouette edges), fades from the glass to its far end and near the floor, fades near a walker's eye, and is modulated by a two octave value noise (still at Simple, drifting at Full). At Full, dust motes drift in the beam, also where the God rays draw the sun's own beam. Balanced draws the prisms; Detailed and Ultra draw the raymarched God rays (docs/god-rays.md) and the prisms then carry the lamps' glow, the motes and the floor patch. A lowered wall (cut-away) has no shaft: it would hang in the air.
- **Lamps** (`src/features/devices/presentation/lamp-volume.tsx`, pure shape and opacity in `src/features/devices/domain/lamp-volume.utils.ts`). A fixture hung from the ceiling draws a cone from its bulb to the floor; every lamp draws a halo around the bulb. Colour and level are the lamp's own frame values (Home Assistant's brightness and colour, eased), so a lamp that is off draws nothing and costs no draw call. Only the first lamps in line get one (`lampRank`, ceiling fixtures first: 6 at Light and Balanced, 14 at Detailed and Ultra). A walker sees them out to 18 m, fading over the last 6. The cone's program is an ordinary basic material with one changed alpha (`onBeforeCompile`), shared by every lamp.
- **Haze** (`airHaze`, `lampGain`, `sunShaftGain`, `raysHaze` in `src/core/lib/volumetric.utils.ts`): fog, a part of heavy rain and a part of snow make the shafts, the halos and the God rays stronger (up to 1.5, 1.9 and 1.8 times); lamps are faint against a bright day and full at night. The distance fog of the world is the sky driver's own and was not changed (it already thickens with weather and never starts nearer than 6 m for a walker): no new full screen fog pass was added, because the beams carry the effect.
- **Reduced motion** keeps every beam, cone and mote still. A moving view draws the drift only while some other motion keeps frames coming: volumetric light never asks for a frame of its own.
- **The rack light**: the halo ribbon of an LED strip in a rack is drawn from Light up (it was Balanced and up).
- **Governor**: slow frames turn God rays off first, then Volumetric light off, then lower the tier.
- **Not built**: rays from lamps through the air by a second raymarch (docs/god-rays.md: the cost is the whole sun effect again), a full screen height fog, temporal jitter and a blur of the existing raymarch (the library's own blur and the 2x2 or 4x4 depth-aware upscale already smooth it).

## Materials

The 3D scene is lit physically: every surface is a standard or physical material (base colour, roughness, metalness, clearcoat, sheen, emissive) lit by the sun (a directional light whose colour and strength follow the real sky), the hemisphere fill, the lamps (real point lights, driven by the state of their Home Assistant lights) and image based light from the sky (`scene.environment`, strength `scene.environmentIntensity` written every frame from the daylight, the weather and the hour: dim at night, bright at noon). What exists and what 0.12.0 added:

| Layer | What it is | Where |
|---|---|---|
| Material classes of catalog parts | wood, fabric, leather, metal, plastic, ceramic, stone, paint, rubber, foam: base roughness, metalness, sheen, a procedural texture (grain, weave, pores) | `materials-pbr.utils.ts`, `pbr-tiles.utils.ts` |
| Kit presets | `WOOD`, `LACQUER`, `STEEL`, `CHROME`, `GLOSS`, `CERAMIC` ... on 20,000 parts | `parts-kit.utils.ts` |
| **Finishes (0.12.0)** | what the part leaves out is filled from the piece and the tier: varnished furniture wood, lacquer, glossy plastic and polished stone get a clearcoat at the tiers that draw layers, velvet, plush and fur get sheen, animals, plants and garden pieces are never glossy; explicit `rough`, `metal`, `coat` on a part win | `material-presets.utils.ts` (`resolveLook`, `hintOf`) |
| Shell | walls (plaster, brick, tile, wood ...), floors (wood, tile, marble, polished concrete ...), slabs: standard materials with a procedural roughness map; glazed wall tile, tile, marble, polished concrete and lacquered boards get a clearcoat at `pbr: full` | `shell-materials.utils.ts`, `materials.utils.ts` (`coat`), `room-floor.tsx` |
| Imported models | the glTF material is kept (colour, normal, metallic-roughness, occlusion, emissive, clearcoat, sheen; at most four pictures a material, enforced by the optimiser); the owner's colour, texture and **Surface** (glossiness, metal) live in private clones of the materials of the placed copy | `model-tint-apply.utils.ts`, `model-surface.utils.ts` |
| Glass | windows and doors are physical glass; catalog glass is a transparent standard material | `window-parts.tsx`, `part-materials.utils.ts` |
| Sky and sun | the painted sky environment (`sky-env.tsx`) turns with the sun so its soft sun box mirrors from where the sun is; the sun's colour and strength, the hemisphere and the environment strength come from `look.utils.ts` and `sky-driver.tsx` | `sky-env.utils.ts` |

**Specular gain.** three scales the whole image based light by one number. The painted sky is dim on purpose (brighter and the sun's shadows wash out, the fill it gives the shadows is the diffuse half), so steel, glass and lacquer mirrored a dim room and drew as charcoal; a material's own `envMapIntensity` is ignored when the environment belongs to the scene. `spec-env.utils.ts` multiplies only the specular lookup of three's `envmap_physical_pars_fragment` by a `SPEC_ENV_GAIN` define a material sets for itself (1 by default: everything else compiles as before). One value, 2.2, for metal, glass, water and coats (three values cost 17 more shader programs at Detailed). It adds shader programs (about 25 at Detailed, see docs/performance-runtime.md), no draw calls, no per-frame cost.

**Tiers** (`knobs().pbr`): **basic** (Eco, Light): roughness only, no metal, no layers; Eco has no environment (the hemisphere fill is stronger instead) and caps an imported model's metalness at 0.35 so a tap does not draw black, Light has the cheap studio environment, whose dark blue dome made a steel fridge draw navy when it was tried with metal (so Light keeps the look it had). **standard** (Balanced): + metalness and class roughness, mirrored in the painted sky with the specular gain. **full** (Detailed, Ultra): + clearcoat and sheen. Screen space reflections were not built: the repo has no SSR pass (the post stack is ambient occlusion, god rays, bloom, grade and anti-aliasing), writing one is a new full-resolution ray march on top of the AO and god rays the same tiers already pay for, and the environment mirror plus the specular gain already gives glossy surfaces a believable reflection of the sky.

**Rules for new surfaces.** Use a kit preset or the class, never a raw `MeshStandardMaterial` with a guessed roughness; the owner's pieces can always be changed with Surface, so do not hide a finish in a texture. Share materials by look (the cache keys round to 0.05). A material that needs a map the shader cannot afford (more than four pictures) is a bug of the importer, not of the scene. Glossy materials must be checked at dawn, noon, dusk and night with the lamps on: no black metal, no blown highlight, no shimmer on a moving camera.

## Limits

Checked in headless Chromium 150 at 390x844, 800x480, 1024x600, 1366x768 and 1920x1080 (Live and Tools in all eight themes, Eco; the rest in Atelier; Balanced spot checks in both Atelier themes). Not checked on a real Raspberry Pi display, with the real fonts on its Chromium, or on e-ink or very low contrast panels. Baseline browser: Chromium 111 (the same as the rest of the app, which already uses `color-mix`); the additions use custom properties, `rgb(r g b / a)`, `:is()` and attribute-prefix selectors, inline SVG data URIs and `font-variant-numeric`, all older than that.
