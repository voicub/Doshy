# Doshy cards for Home Assistant dashboards (native)

Doshy ships a family of **native Lovelace cards**: charts, gauges, energy flow, lights, climate, scenes, media, weather and more. They are ordinary Home Assistant custom cards (no iframe, no Doshy server): they read states and call services straight from Home Assistant's own `hass` object, so they work over https and Nabu Casa, on any Home Assistant install, even when Doshy itself is not running, and they feel like part of Home Assistant: **by default they are drawn from your Home Assistant theme** (its card surface, corners, font and colours, dark or light, any custom theme). They can still look like Doshy when you ask: the [Look](mobile.md) system has 13 presets such as Atelier, Aurora and Cyber Neon, a palette and card styles glass, neon, solid, outline, neumorph, brutal, paper and holo, so a dashboard of cards can be as calm or as wild as you like.

A ready made dashboard that puts them to work (every room, climate and energy, security, a wall tablet view) is in [lovelace-dashboard.md](lovelace-dashboard.md), with a generator that builds it for your home.

The older [iframe card](lovelace-card.md) (`doshy-card`) shows Doshy's 3D home or a mobile dashboard and needs Doshy reachable from the browser. The native cards need nothing but the integration.

- [Install and first card](#install-and-first-card)
- [The config model](#the-config-model): elements, style settings, rules, visibility, actions, templates
- [Look, theme, performance](#look-theme-performance)
- [Customizing from outside](#customizing-from-outside-card_mod-parts-css-variables)
- [The visual editor](#the-visual-editor)
- [The catalogue](#the-catalogue)
- [doshy-button](#doshy-button) (the generic button, documented here)
- [Phone, touch and Safari](#phone-touch-and-safari): sizing, touch behaviour, the iOS baseline, rules for card authors
- [Performance and limits](#performance-and-limits)
- [Phone audit](#phone-audit)
- [Verifying without Home Assistant](#verifying-without-home-assistant)
- [Building the bundle and adding a card](#building-the-bundle-and-adding-a-card)

## Install and first card

1. Install the Doshy integration with HACS and set it up (steps B in [home-assistant.md](home-assistant.md)). **Restart Home Assistant after installing or updating**, then reload the browser page (a hard reload, or clear the app cache in the companion app). The integration loads one module, `/doshy-card/cards/doshy-cards.js?v=<version>`, on every dashboard (the version in the address makes the browser fetch a new bundle after an update).
2. Open a dashboard, **Edit dashboard > Add card**, search for **Doshy**. Every card is in the picker with a live preview, and its visual editor has every option.
3. Or in YAML (**Add card > Manual**):

```yaml
type: custom:doshy-button
entity: light.living_room
```

A new card from the picker is filled with real entities of your Home Assistant (a light, a temperature sensor, ...), so it shows something at once.

**One look for all cards.** Settings > Devices & services > Doshy > **Configure > Look of the native Lovelace cards** sets a default preset and a few overrides (card style, accent, glow, corner radius) that every card starts from; a card's own `look:` is laid over it. Without it every card follows your Home Assistant theme (`look: ha`, see [Follow Home Assistant](#follow-home-assistant-the-ha-look)); choose Atelier there for the warm ink, parchment and brass look.

## The config model

Every Doshy card shares these keys (each card adds its own, see its section):

| Key | Default | What it does |
|---|---|---|
| `type` | | `custom:doshy-<name>` |
| `entity` | | The card's main entity, for cards that have one |
| `name` | the entity's name | A title that replaces the entity name. Templates work |
| `icon` | the entity's icon | An `mdi:` icon for the card's own entity |
| `look` | the global default, else `ha` | A [Look](#look-theme-performance): `ha` (follow the Home Assistant theme), a preset id, or a preset id and sparse overrides |
| `theme` | `auto` | `auto` follows Home Assistant's dark or light theme; `dark` or `light` forces one |
| `performance` | `auto` | `auto`, `eco` or `full`, see [Look, theme, performance](#look-theme-performance) |
| `templating` | `simple` | `simple`: `{{ ... }}` templates evaluated in the card. `jinja`: Home Assistant renders text templates (any Jinja) |
| `height` | the card's own | A minimum height in pixels (40 to 1600) |
| `elements` | | Per element styling, below |
| `rules` | | Style rules by state, below |
| `visibility` | | Show the card only when conditions hold, below |
| `tap_action`, `hold_action`, `double_tap_action` | the card's own | Actions, below |

A wrong value never produces a blank card: the card shows a message that names the key to fix (for example `"layout" must be one of: vertical, horizontal, compact, icon.`), and the elements list tells you the valid element names when you misspell one.

### Elements and style settings

Every visible part of a card is an **element** with a name: a button has `icon`, `icon_bg`, `name`, `state`, `secondary`, `badge`; a chart has `axis_x`, `grid`, `line`, `area`, `legend`, `tooltip` and more; every card also has `card` (its surface). Each card section lists its elements. Style any element on its own:

```yaml
type: custom:doshy-button
entity: light.living_room
elements:
  icon:
    color: state          # the light's own colour
    size: 36
    animation: pulse
    animation_speed: 0.5
  name:
    font_family: serif
    font_size: 18
    letter_spacing: 1
  card:
    glow: 60
    border: 2
    border_color: accent2
```

The style settings an element can have (an element offers the ones that make sense for it, the editor shows only those; a setting left out keeps the Look and the card's default):

| Setting | What it does |
|---|---|
| `color` | Any CSS colour (`#ff8800`, `rgb(255 136 0)`, `hsl(...)`), a theme variable (`var(--primary-color)`), a Home Assistant colour name (`primary`, `red`, `amber`, ...), `accent`, `accent2` or `text` (the Look's colours), or `state` (the entity's own colour: the colour a light shines, heating orange or cooling blue for a thermostat, the accent otherwise) |
| `opacity` | 0 to 1 |
| `size` | Pixels: an icon, a dot, a ring thickness |
| `width` | Pixels: a line or bar width |
| `dash` | An SVG dash pattern such as `4 3` for lines |
| `fill`, `gradient`, `gradient_to` | Fill opacity of an area or bar (0 to 1), fade the fill out, the colour it fades to |
| `background` | A CSS colour or gradient colour |
| `font_family` | `system`, `geist`, `mono`, `serif`, `rounded`, `condensed`, or any CSS font stack |
| `font_size`, `font_weight`, `letter_spacing` | Pixels, 100 to 900, pixels |
| `align` | `left`, `center`, `right` |
| `padding`, `radius`, `border`, `border_color` | Pixels, pixels, pixels, a colour |
| `shadow`, `glow`, `blur` | 0 to 100 shadow, 0 to 100 glow in the element's colour, pixels of background blur |
| `animation`, `animation_speed` | `none`, `pulse`, `breathe`, `spin`, `bloom`; 0.25 to 4 (1 is normal). Animations run only at the full [performance tier](#look-theme-performance) |
| `visible` | `false` hides the element |
| `icon`, `picture` | An `mdi:` icon (empty: the entity's own), or an image address |
| `text` | The element's text, with templates |

Values are cleaned: numbers are kept inside their range, and a colour or font that could end a CSS declaration (`;`, braces, `url(`) is dropped.

### Style rules

`rules` restyle elements by state, with no automation and no template:

```yaml
type: custom:doshy-button
entity: sensor.power_now
rules:
  - operator: ">"
    value: 2000
    element: icon
    style: { color: "#ff5555", animation: breathe }
  - entity: binary_sensor.front_door
    value: "on"
    element: card
    style: { glow: 80, border_color: "#ff5555" }
  - attribute: battery_level
    operator: between
    value: 0
    value2: 15
    element: "*"
    style: { opacity: 0.6 }
```

A rule has `entity` (default: the card's own), `attribute` (default: the state), `operator` (`=` default, `!=`, `<`, `>`, `<=`, `>=`, `in` with a comma separated list, `between` with `value` and `value2`, `contains`), `value`, `element` (an element name, `card` by default, or `*` for all) and `style` (any style settings above, plus `icon` and `text`). Numbers compare as numbers when both sides are numbers, text compares without case. All matching rules apply in order; later ones win; rules for `*` apply first. Cards whose rows are entities (lights, bars, sensors) evaluate the rules per row, with the row's entity as the default.

### Visibility

`visibility` follows Home Assistant's own conditions: all of them must hold (no list shows the card).

```yaml
visibility:
  - condition: state
    entity: person.anna
    state: home
  - condition: numeric_state
    entity: sensor.outside_temperature
    below: 10
  - condition: screen
    media_query: "(min-width: 768px)"
  - condition: user
    users: [4f7a0c2e...]
  - condition: or
    conditions: [...]
```

`state` (with `state` and `state_not`, a string or a list, optional `attribute`), `numeric_state` (`above` and `below`, numbers or entity ids), `screen`, `user`, and the nesting `and`, `or` and `not` (none of them holds). A condition on a missing entity is false.

### Actions

`tap_action`, `hold_action` and `double_tap_action` use Home Assistant's action objects: `more-info`, `toggle`, `perform-action` (or `call-service`) with `perform_action: light.turn_on`, `data` and `target`, `navigate` with `navigation_path`, `url` with `url_path` (web addresses only, never `javascript:`), `none`, plus **`doshy-scene`**: run the entity as a scene, script, automation or button. `confirmation: true` (or `{ text: "Sure?" }`) asks first. At the card level they apply to the whole card; under `elements.<name>` they apply to that element (an element with none of its own falls back to the card level, then to the card's default). `toggle` on an entity with nothing to toggle (a sensor) opens its details instead. A hold fires while the finger is down, and on a phone gives a short buzz where the browser allows it.

### Text templates

Wherever the editor says "templates work", a small, safe subset of Jinja is evaluated in the card (parsed, never run as JavaScript):

- Values: `{{ state }}`, `{{ name }}`, `{{ entity_id }}`, `{{ unit }}`, `{{ attr.brightness }}` or `{{ attr['brightness'] }}`, and `{{ states('sensor.x') }}`, `{{ state_attr('light.a', 'brightness') }}`, `{{ is_state('light.a', 'on') }}`, `{{ has_value('sensor.x') }}`.
- Numbers and text: `+ - * /`, parentheses, quoted text.
- Filters: `round(n)`, `int`, `float`, `abs`, `upper`, `lower`, `title`, `capitalize`, `trim`, `default(x)`, `replace(a, b)`, `truncate(n)`, `length`, `string`, `fmt(n)`, `percent(n)`. Filters bind tighter than operators, as in Jinja: write `{{ (attr.brightness / 2.55) | round(0) }}`.
- Anything it does not understand renders empty instead of breaking the card. Blocks such as `{% if %}` need real Jinja: set `templating: jinja` and Home Assistant renders the text templates through its own `render_template` (needs the websocket connection, so it shows the simple rendering for a moment first).

## Look, theme, performance

`look` is `ha` (the default), a preset id, or a preset and sparse overrides; only what you set changes. `look: ha` and `look: { preset: ha }` are the same:

```yaml
look:
  preset: cyber-neon          # ha (the default, Follow Home Assistant), atelier, aurora, cyber-neon, synthwave, holo-glass, midnight-ink, paper-light, brutalist, terminal-green, sunset-mesh, mono-minimal, candy-pop, classic
  palette: { accent: "#ff7ad9", accent2: "#ffd166" }   # also bg1, bg2, bg3, text, ink (#rrggbb)
  card: { style: neon, blur: 18, border: 2, shadow: 50, tint: 40 }   # style: glass solid outline neon neumorph brutal paper holo
  shape: { radius: 22, corners: squircle }              # round squircle cut pill
  type: { family: geist, scale: 1.05, weight: 600, numerals: tabular }
  fx: { glow: 60, grain: 8, scanlines: false }
  icons: { size: 1.1 }
  background: { kind: aurora, angle: 160, intensity: 70, speed: 30 }   # solid gradient mesh aurora grid noise stars
```

- **`ha` (Follow Home Assistant)** is the default of every card: the card is drawn from the CSS variables of the Home Assistant theme it is shown in, so it matches the built-in cards, in dark and in light, in the default themes and in any custom theme, and follows a theme switch at once. See [Follow Home Assistant](#follow-home-assistant-the-ha-look). **Atelier** (warm ink, parchment and one brass accent) and the other presets bring their own colours: set `look: { preset: atelier }` on a card, or pick it in the editor, or for every card in Settings > Devices & services > Doshy > Configure.
- **Classic** takes its colours from your Home Assistant theme too but keeps the older mobile look's shape and type; `ha` is the one that also takes the theme's card surface, border, corner radius, shadow and font.
- The presets that can (Atelier, Aurora, Holo Glass, Sunset Mesh, Mono Minimal, Candy Pop) re-derive their colours for a light theme; the others (Paper, Brutalist, Cyber Neon...) keep their own. Every preset is held to WCAG AA contrast on its own surface by the Look engine; colours you override are your choice.
- `theme: light` or `dark` forces a scheme for one card.
- **`performance`**: `eco` draws everything still (no animation, no backdrop blur, no grain), `full` runs the effects, `auto` (default) is `eco` when the device asks for reduced motion (and a lighter tier on weak devices). Chart draw-in, flowing particles, glows that pulse, count-up numbers and animated waves all follow it.

### Follow Home Assistant (the `ha` look)

The default look draws a card from Home Assistant's own CSS variables with sensible fallbacks, so it matches the built-in cards in whatever theme the dashboard is shown in (the default dark and light themes, a custom theme from `themes:`, a per user theme, `card_mod` on a view) and follows dark and light switching. Nothing of the Doshy theme is used: no brass accent, no display fonts, no gradients or glow. The structure of every card, its behaviour and its [elements](#elements-and-style-settings) are the same as in any other look.

| What | Home Assistant variable (first one set wins) | Fallback |
|---|---|---|
| Surface | `--ha-card-background`, `--card-background-color` | `#1c1c1c` dark, `#fff` light |
| Border | `--ha-card-border-width` + `--ha-card-border-color`, then `--divider-color` | 1 px |
| Corner radius | `--ha-card-border-radius` | 12 px |
| Shadow | `--ha-card-box-shadow` | none |
| Font, size, weight | `--ha-font-family-body` then `--paper-font-body1_-_font-family`, `--ha-font-size-m`, `--ha-font-weight-normal` | the page font, 14 px, 400 |
| Text | `--primary-text-color`, secondary text `--secondary-text-color` | `#e1e1e1` / `#9b9b9b` dark, `#212121` / `#727272` light |
| Accent, second accent | `--primary-color`, `--accent-color` | `#03a9f4`, `#ff9800` |
| Fills | `--secondary-background-color` | `#282828` dark, `#e5e5e5` light |
| Status colours | `--success-color`, `--warning-color`, `--error-color`, `--state-climate-heat-color`, `--state-climate-cool-color` | `#43a047`, `#ffa600`, `#db4437`, `#ff8100`, `#2b9af9` |

How it is built: a card asks the browser for the computed value of each variable (`getComputedStyle` of the card, a hidden probe turns `hsl()`, `color-mix()` or a variable chain into a colour), keeps the answer until a variable changes, and repaints when Home Assistant changes `hass.themes` or the user's selected theme. The surface, border, radius, shadow and font are written as `var(--ha-card-...)` references, so they follow the theme with no repaint at all. A translucent card surface is laid over the page colour before any contrast is computed. Home Assistant's `--rgb-*` variables are not used: they hold comma separated numbers, which the cards' `rgb(r g b / alpha)` mixing cannot read. The colours are kept as the theme gives them when they read on the card, and the few that do not are moved along their own lightness just far enough (WCAG 2.2 AA): text 4.5:1 (also secondary text at the opacity the cards draw it, and muted text at 60 %), the status colours 4.5:1 (one colour serves a dot, a bar and a word), the accent as text 4.5:1 and as an icon or line 3:1. Home Assistant's own default light primary `#03a9f4` is 2.8:1 on white, so in the light theme the accent is the same blue a little darker, and the warning orange is the same orange darker; the dark theme is untouched. Charts, pies, bars, radars and treemaps grow their series colours from the primary and accent colour (calmed, never a rainbow); the fixed status colours of the cards (open door amber, good green, bad red, heating orange, cooling blue) are `--warning-color`, `--success-color`, `--error-color`, `--state-climate-heat-color`, `--state-climate-cool-color`. The big glows, auras and posters of the other looks are toned down; lights keep the colour they really shine.

What you can still set on the look: `palette.accent`, `palette.accent2` and `palette.text` replace the theme's (the contrast repair still applies), `shape.radius` or `shape.corners` replace the theme's radius, `type.family` and `type.weight` the font, `card.style` swaps the card skin (`ha` is the default skin), `fx.glow`. `theme: dark` or `theme: light` on a card fixes it to the default Home Assistant dark or light theme instead of the live variables.

To keep the old brass look on a card write `look: { preset: atelier }`; for every card at once choose it in Settings > Devices & services > Doshy > Configure > Look of the native Lovelace cards (the integration's default is `ha`), or put `look: { preset: atelier }` on every card of a dashboard (the dashboard generator's `--look atelier` does that). A dashboard that already sets a look on its cards keeps it.

## Customizing from outside (card_mod, parts, CSS variables)

The card's shadow root holds one `ha-card`, so [card_mod](https://github.com/thomasloven/lovelace-card-mod) works on every Doshy card:

```yaml
type: custom:doshy-button
entity: light.living_room
card_mod:
  style: |
    ha-card { --doshy-accent: hotpink; --doshy-radius: 32px; }
```

CSS variables you can set on `ha-card` (or on a parent such as a view): `--doshy-accent`, `--doshy-accent2`, `--doshy-text`, `--doshy-radius`, `--doshy-gap`. Exposed parts for `::part()`: `card`, `icon`, `tooltip`. The Look's own variables (`--ml-accent`, `--ml-text`, `--ml-radius`, `--ml-glow`, ...) are set on the same element.

In the default `ha` look the card is also moved by the variables Home Assistant's own cards read, so a theme or `card_mod` that sets `--ha-card-background`, `--ha-card-border-radius`, `--ha-card-border-width`, `--ha-card-border-color`, `--ha-card-box-shadow` or `--ha-font-family-body` on a view, a section or one card changes the Doshy cards beside the built-in ones.

## The visual editor

Every card's editor is built from the card's description, so an option that exists is in the editor. Tabs:

- **Content**: the card's own settings (entity pickers, layout, options, per row lists you add, move and remove).
- **Look**: preset, light or dark, performance, card style and shape, palette, background, glow, font.
- **Elements**: one collapsible section per element with its style settings (colour, size, font, border, glow, animation, visibility, icon, actions...) and a reset button.
- **Actions**: the card level tap, hold and double tap.
- **Advanced**: minimum height, text templates, **style rules** and **visibility conditions** as rows you edit (nested `and`, `or`, `not` conditions: use the code editor).

Home Assistant's card dialog shows a live preview next to it. The code editor (YAML) shows the same config; mixing the two is fine.

## The catalogue

Thirty-three cards in eleven families. Every card has the shared model above (elements, rules, visibility, actions, templates, Look), a visual editor, and a stub config that fills itself from your real entities.

**Charts and statistics** ([charts](lovelace-cards-charts.md), [shapes](lovelace-cards-shapes.md), [gauges](lovelace-cards-gauges.md), [grids](lovelace-cards-grids.md))

| Card | What it is |
|---|---|
| `doshy-chart` | Line, area, step, spline, bar, stacked, grouped and scatter charts of history and long-term statistics: dual axes, min and max bands, thresholds, annotations, compare to the previous period, zoom and pan, period switcher, legend, crosshair |
| `doshy-pie` | Pie, donut, half donut, rose and sunburst, centre total, other bucket, legend, explode on tap |
| `doshy-bar` | Horizontal and vertical bars, rankings, bullet charts, progress bars, stacked bars, with icons and live values |
| `doshy-radar` | Radar chart with up to 4 series |
| `doshy-treemap` | Treemap of entity values, nested in groups |
| `doshy-gauge` | Radial, speedometer, half, linear, activity rings, thermometer, liquid tank with colour zones |
| `doshy-stat` | Big number tile with count-up, change against the previous period, sparkline and thresholds |
| `doshy-sparkline` | Compact trend tiles, one or a wall of many |
| `doshy-histogram` | Distribution of a sensor, or its average day |
| `doshy-heatmap` | Calendar heatmap, hour by weekday matrix, month by day grid |
| `doshy-timeline` | State history swimlanes for doors, presence, heating and any state |

**Energy** ([energy flow and power](lovelace-cards-energy.md), [bars and Sankey](lovelace-cards-energy-stats.md))

| Card | What it is |
|---|---|
| `doshy-energy-flow` | Animated flow of solar, grid, battery, home, EV and devices: diagram, live Sankey, orbit and compact layouts; from your sensors or the Energy dashboard |
| `doshy-power-now` | Live power with automatic W or kW, level colour, sparkline, maximum today and cost per hour |
| `doshy-energy-bars` | Day, week, month and year consumption and production bars, self-sufficiency rings, cost and CO2 |
| `doshy-energy-sankey` | Sankey of grid, solar, battery, home and devices over a period or live |

**Home** ([lights, climate, room, scenes](lovelace-cards-home.md), [humidifier](lovelace-cards-humidifier.md), [media, weather, people, covers](lovelace-cards-media.md), [quick, ticker, clock, hero, sensors, floorplan](lovelace-cards-misc.md))

| Card | What it is |
|---|---|
| `doshy-button` | The generic button for any entity (documented below) |
| `doshy-lights` | Glowing orbs in the lights' real colour: tap, drag to dim, hold, colour picker |
| `doshy-climate` | Thermostat ring with drag, steps, modes, presets, humidity and a heat and cool range |
| `doshy-humidifier` | Dehumidifier or humidifier like a thermostat: ring you drag to the target humidity, reading needle, comfort band, power, modes, plug chips; compact, stat and tiles layouts |
| `doshy-room` | One room from a Home Assistant area: chips, light orbs, scenes, tiles |
| `doshy-scenes` | Scene and script posters: carousel, grid, list, chips |
| `doshy-media` | Now playing with blurred art, live progress, seek, volume, sources |
| `doshy-weather` | Condition orb, forecast curve (daily and hourly from `weather/subscribe_forecast`) |
| `doshy-people` | Avatars with a status ring, battery and distance |
| `doshy-covers` | Blinds, shutters, garage: drag to a position, tilt, open all |
| `doshy-quick` | A grid of big action buttons |
| `doshy-ticker` | Alerts and anomaly feed |
| `doshy-clock` | Clock, date and greeting: digital, analog, flip |
| `doshy-hero` | Greeting header with status chips |
| `doshy-sensors` | Stat wall of sensor tiles with sparklines |
| `doshy-floorplan` | A floor plan from a plan you paste into the config, with live devices (needs no Doshy server) |

**Health** ([health](lovelace-cards-health.md))

| Card | What it is |
|---|---|
| `doshy-health` | Activity rings, steps, heart rate, sleep and 7 or 30 day trends of the people in your home, found by itself from the health sensors of the Companion app, Health Auto Export or any integration; values can be hidden until tapped. For information only |

**Homelab** ([services](lovelace-cards-services.md))

| Card | What it is |
|---|---|
| `doshy-services` | Your VMs, containers, apps, services and storage grouped by host: a status dot and word per service, optional CPU, memory, disk and uptime, a `7 of 8 running` summary, as a list, tiles, one line of dots or a table. For Proxmox, TrueNAS, Docker or anything with a status entity |

### doshy-button

The generic super button for any entity (or no entity: a pure action button). A glowing icon in the entity's real colour, name, state, an optional second line and a badge.

```yaml
type: custom:doshy-button
entity: light.living_room
layout: vertical
secondary: "{{ attr.brightness_pct }} %"
```

| Option | Default | What it does |
|---|---|---|
| `entity` | | The entity the button shows and acts on |
| `layout` | `vertical` | `vertical`, `horizontal`, `compact` (icon and name only) or `icon` (just the icon) |
| `show_icon` | `true` | Show the icon |
| `show_name` | `true` | Show the name |
| `show_state` | `true` | Show the state |
| `secondary` | | A template for a second line: `{{ attr.brightness_pct }}%` |
| `badge` | | A short template shown in the corner of the icon |
| `active_color` | `state` | The colour when the entity is on: `state` (light colour or accent) or any CSS colour |
| `fill_when_on` | `false` | Fill the whole button with that colour when on |

Elements: `icon` (icon, anim, visibility, actions), `icon_bg` (box, anim: the glowing disc), `name`, `state`, `secondary` (text, visibility), `badge` (text, box, anim, visibility), `card`.

Default actions: tap toggles (or opens the details of an entity that cannot be toggled), hold opens the details.

```yaml
type: custom:doshy-button
entity: sensor.power_now
layout: horizontal
look: { preset: terminal-green }
rules:
  - operator: ">"
    value: 1000
    element: icon
    style: { color: "#ff5555", animation: breathe }
```

## Phone, touch and Safari

The cards are used on iPhones (the Home Assistant app is a WKWebView: the Safari engine, not Chrome), in phone browsers and on wall tablets, so they are built and checked for a 320 to 430 px wide screen and a finger first.

**Sizing in the sections view.** `getGridOptions()` returns `rows: auto`, so a card takes the height of its content. A fixed number of rows cuts the card off whenever its content is taller, and how tall the content is depends on the width the card gets (a phone shows a 12 column card about 360 px wide). A dashboard that sets `grid_options.rows` itself keeps its number, and a card in such a fixed cell scrolls its own body instead of clipping it where it has a long body (the climate, chart, heatmap, timeline and bar cards). `getCardSize()` (the masonry view) follows the measured height.

**Touch behaviour.** What every card does, and what to keep when you change one:

- A page swipe that starts on a card scrolls the page. Cards, tiles and buttons use `touch-action: manipulation` (no 300 ms wait, no double tap zoom) or `pan-y`; `none` is only on the part a finger really drags: a drag handle (`data-drag`), the thermostat and humidity rings, the colour wheel, a zoomed floor plan. Drag handles that move one axis say so (`pan-x` for a vertical drag, `pan-y` for a horizontal one) and the page scrolls on the other axis. The thermostat's middle (the numbers) scrolls the page; only its ring, a donut shaped overlay, drags.
- A drag ends cleanly on `pointercancel` (the browser took the touch to scroll): no half set value, no stuck "dragging" look. A swipe across a slider's axis never changes it.
- A long press (a hold action) shows no iOS callout, selects no text and opens no context menu (`-webkit-touch-callout: none`, `user-select: none` on every tile and button), and the grey tap flash is off.
- `:hover` rules apply only where the device really hovers: the kit wraps every `:hover` selector of a card's stylesheet in `@media (hover: hover)` (`css-hover.utils.ts`), so a hover colour does not stay painted after a tap. Write plain `:hover` in card CSS. Focus rings are `:focus-visible` only.
- A button smaller than 44 px gets an invisible 44 px hit area on touch screens (`@media (pointer: coarse)`); real controls are 44 px or have that hit area. Dense data marks (a bar, a heatmap cell, a legend swatch) stay small and show their tooltip on touch instead.
- A horizontal scroller (the scene carousel, the room's scene row, the people row, the quick rail, the forecast) has `overscroll-behavior-x: contain` and scroll snap where it is a carousel, and a hidden scrollbar uses both `scrollbar-width: none` and `::-webkit-scrollbar` (Safari before 18.2 ignores the first).
- A card shown in a panel view (Home Assistant sets `isPanel`) keeps its last line above the iPhone home bar (`env(safe-area-inset-bottom)`). The iOS text size adjustment is off (`-webkit-text-size-adjust: 100%`).
- Text on a phone is at least 11 px (axis ticks 10 px at the least): an SVG chart is drawn at its real pixel width instead of being scaled down, or its text is scaled back up.

**Light-like switches.** A plain `switch` (or `input_boolean`) that drives a light, a smart plug or a relay, is drawn by Home Assistant with the generic switch glyph. When it has no icon set in Home Assistant, no row `icon`, and its name (or entity id) says `light`, `lamp`, `lampe`, `bulb`, `spot`, `sconce` or `chandelier` as a whole word, the cards draw `mdi:lamp` (for "lamp") or `mdi:ceiling-light` instead. An `icon` on the row (`{ entity: switch.hall, icon: mdi:ceiling-light }`, in `doshy-lights`, `doshy-quick`, `doshy-room` and the other row cards), or an icon set on the entity in Home Assistant, always wins. A switch with a device class other than `outlet` and `switch` is left alone.

**Safari and the iOS app.** The baseline is **iOS 16.4 and Safari 16.4**. The bundle is built for the `safari16` target (`scripts/build-cards.mjs`), so esbuild rewrites what Safari 16 lacks. What the cards use and where it needs care: `color-mix(in srgb, ...)` (16.2), `:has()` (15.4), container queries `container-type` and `@container` (16.0), `aspect-ratio`, `inset`, flex `gap`, `overscroll-behavior` (16.0), `Array.prototype.findLast` (15.4), `Intl.RelativeTimeFormat` and `DateTimeFormat.formatRange`, `ResizeObserver`, `IntersectionObserver`, pointer events. Prefixed twins are written where Safari needs them: `-webkit-backdrop-filter` (iOS before 18), `-webkit-user-select`, `-webkit-touch-callout`, `-webkit-text-size-adjust`, `-webkit-mask` and `::-webkit-scrollbar`; `corner-shape` (squircle corners) is ignored by Safari and falls back to round corners. Not used: `@property` (it does not work inside a shadow root, the declaration was dead and is gone), lookbehind regular expressions, class static blocks, top level `await`, `structuredClone`, `requestIdleCallback`, `Array.prototype.at`, `toSorted`, `Object.groupBy`, `Promise.withResolvers`, `dvh`, `oklch`. `Date.parse` does not accept `2026-05-01 08:00` in Safari: times a user types (annotations, series) or a sensor reports in that form go through `parseDateText` (`lovelace-time.utils.ts`), which turns the space into a `T`. `navigator.vibrate` does not exist on iOS: the haptic tick on a hold is skipped there.

**For card authors: names Home Assistant owns.** Home Assistant assigns properties straight onto every card element it creates: `layout` (a string such as `grid`), `isPanel`, `preview`, and in some views `hass`, `lovelace`, `editMode`, `narrow`. A class member of the same name is silently replaced: `doshy-weather` once had a private method `layout()`, Home Assistant overwrote it with the string `grid` and the card drew "this.layout is not a function". So a card class never declares a member (method, getter or field) called `layout`, `isPanel`, `preview`, `lovelace`, `editMode`, `narrow`, or any `HTMLElement` member (`hidden`, `title`, `style`, `part`, `slot`, `dir`, `lang`, `id`, `inert`, `popover`, `translate`, `draggable`, `tabIndex`...). The only property the kit defines that Home Assistant also sets is `hass` (a setter, on purpose). `test/features/lovelace/presentation/card-members.test.ts` reads every card class and fails on such a name; the fake page assigns `layout`, `isPanel` and `preview` on every card like Home Assistant does, and the phone audit also checks the live classes. A config key may still be called `layout` (several cards have one): it lives in `this.cfg`, not on the element.

## Performance and limits

- An idle card has no timers faster than a second and no JavaScript animation: motion is CSS, only at the full tier. A card off screen does not repaint (it paints once when it scrolls back).
- Charts and bars cap what they draw (about one point per two pixels, never more than 600 per series) and ask Home Assistant for history and long-term statistics through one cached, throttled helper (a minute for history, five minutes for statistics).
- Painting is diffed into the live DOM, so transitions run and a drag in progress is never interrupted.
- The native cards need the recorder (history and statistics) for anything that plots time; without it those cards say so.
- Limits: the cards read what `hass` gives them, so they show what the logged-in user may see. The editors are built on Home Assistant's own `ha-form` selectors, so they need a Home Assistant that has them (the version `hacs.json` asks for; older ones can still use the cards from YAML).

## Phone audit

`node scripts/lovelace-fake/phone-audit.mjs` renders every scenario of every card (about 195) on the fake Lovelace page in a private headless Chrome with touch emulation (`pointer: coarse`, `hover: none`), at 320, 360, 390, 430 and 768 px, dark and light, in the default Follow Home Assistant look and then in Atelier and Classic, with the cards also forced to half width (`--cols 6`) and at a device scale of 2, and a probe (`scripts/lovelace-fake/phone-probe.js`, its measuring helpers in `phone-probe-kit.js`) measures each card:

| Defect | What it means | Severity |
|---|---|---|
| `page-overflow-x`, `card-outside-viewport` | the page or a card is wider than the screen | high |
| `empty`, `draw-error`, `no-height` | a card drew nothing, drew an error, or is under 20 px tall | high |
| `text-clipped`, `control-clipped`, `content-clipped` | text, a control or the content is cut off by the card or a box | high |
| `text-overlap` | two texts cover each other | high |
| `text-over-line` | a text sits on a drawn graph line | medium |
| `small-text` | under 11 px effective (an SVG text is measured after its viewBox scaling); under 9 px is high | medium, high |
| `tap-target` | a control under 44 px, counting the invisible hit area (under 24 px is high); a data surface under 24 px is medium | high, medium, low |
| `scroll-trap`, `drag-scrolls`, `touch-action-auto` | a finger cannot scroll the page from a big part of the card; a drag handle lets the browser scroll; a tap target without `touch-action: manipulation` | medium, high, medium |
| `hover-ungated`, `member-collision` | a `:hover` rule outside `@media (hover: hover)`; a class member Home Assistant or the platform overwrites | medium, high |
| `rows-too-small`, `rows-too-large`, `grid-options`, `card-size` | the card does not fit the rows `getGridOptions()` claims; the options are malformed | high, low, medium, medium |
| `pill-wrap`, `dead-space`, `ellipsis`, `scroller`, `scroller-chain`, `tip-target` | polish and facts: a pill that wraps to two lines, empty space, a truncated label, horizontal scrollers and their chaining | medium, low, info |

It writes a JSON report (`--out`, default `/tmp/doshy-phone-audit.json`: every finding with the scenarios, widths and looks) and prints a table; it exits 1 while a high finding is left. `--quick` (360 and 320 px, dark and light, default look) takes about six minutes, the full plan about twenty; `--widths`, `--themes`, `--looks` (`ha`, `atelier`, `classic`), `--cols`, `--scale` and `--only <scenario names>` pick a slice. `--dashboard` audits the generated dashboard instead ([lovelace-dashboard.md](lovelace-dashboard.md)) view by view on its preview page. The browser sweep (`npm run test:cards-browser`, not part of `npm test`) runs the probe on every scenario at a phone width and fails on a high finding.

It measures geometry, which is the same in Chrome and in Safari; it cannot judge taste, so look at screenshots too, and it cannot see what only a real iPhone shows (the WKWebView's own scrolling and rubber banding, the notch, real fonts, the real `ha-icon` and `ha-card`).

## Verifying without Home Assistant

The repository has a **fake Lovelace page** (`scripts/lovelace-fake`): a page that loads the real bundle with a fake `hass` (a household of lights, climate, sensors, media, weather, covers, scenes; deterministic history and statistics; a service call spy; a fake `render_template`) and minimal, clearly labelled **stand-ins** for `ha-card`, `ha-icon`, `ha-state-icon` and `ha-form`. `node scripts/lovelace-fake/server.mjs 3201` serves it (`/?s=<scenario>&w=390&dark=1&editor=0`); `npm run test:cards-browser` loads every scenario (about 170) in a real Chrome (CHROME_BIN, or a usual install) in dark on a phone and in light on a wide screen and fails on any error or empty card; it takes a couple of minutes, so it is not part of `npm test`. Pure logic (rules, templates, actions, style, schema, series, chart and card maths, look resolution and contrast) is unit tested with Vitest under `test/features/lovelace`.

**Home Assistant themes on the fake page.** `scripts/lovelace-fake/ha-themes.js` sets the variables a real theme sets on `<html>` (including the `--rgb-*` ones with commas, as Home Assistant publishes them): `?theme=ha-dark` (default), `ha-light` (the default when `dark=0`), `blue-dark` (blue primary, 16 px corners, no border, a shadow) and `green-light` (green primary, 6 px corners, a 2 px border, a serif font), and `window.__fake.setTheme(name)` switches live the way Home Assistant does (new variables, new `hass.themes`). `?compare=1` puts stand-ins of Home Assistant's own tile and entities cards (`stand-ins-builtin.js`, built from the same variables the frontend uses) in front of a scenario, so a Doshy card can be judged next to them; `?nolook=1` draws every card in the default look even where a scenario sets its own.

What only a real Home Assistant can confirm: the real `ha-form` selectors and the entity, icon and action pickers in the editor, real `ha-icon` and `ha-state-icon` glyphs, the picker preview, real themes and `card_mod`, `hass.formatEntityState` wording, the recorder's history and statistics answers, live `render_template` subscriptions and the energy preferences.

## Building the bundle and adding a card

The bundle `custom_components/doshy/www/cards/doshy-cards.js` is generated from `src/features/lovelace` by `node scripts/build-cards.mjs` (esbuild, a dev dependency only) and **committed**, because HACS installs from the repository without a build step. `npm test` fails when it is stale (`node scripts/build-cards.mjs --check`), so run `npm run build:cards` and commit the file with any change under `src/features/lovelace` (or the Look engine files it bundles).

Design choice: one source of truth. The cards import the Look engine (presets, resolve, contrast, css variables) from the same TypeScript the mobile dashboards use, through one adapter, `src/features/lovelace/domain/look.adapter.ts`; when the mobile dashboards are removed only that file changes. A copy of the maths in plain JavaScript would drift.

A card is two files: `src/features/lovelace/domain/doshy-<name>.spec.ts` (the card as data: fields, elements, stub config, grid size, made with `makeSpec`) and `src/features/lovelace/presentation/doshy-<name>.element.ts` (a class extending `DoshyBase` that implements `content()`). The bundle picks up every `doshy-*.element.ts`; `test/features/lovelace/cards-catalogue.test.ts` holds each card to the rules above (well formed spec, element file, every option and element documented in `docs/lovelace-cards*.md`).
