# Doshy grid cards: heatmap and timeline

Two native Lovelace cards that draw time as a grid. Both are part of the Doshy card bundle (`/doshy/cards/doshy-cards.js`), follow the Look of the card (palette, card style, fonts), respect the performance tier (Eco and reduced motion draw everything still), and style every part on its own through `elements`, `rules` and the actions. The options every Doshy card shares (`look`, `theme`, `performance`, `height`, `rules`, `visibility`, `tap_action`, `hold_action`, `double_tap_action`, `templating`) are described in `docs/lovelace-cards.md`; this page lists what is specific to these two cards.

Everything below can also be set in the visual editor: the Content tab for the data and the scale, the Look tab for the cell and lane shapes, the Elements tab for the parts, the Advanced tab for rules.

### doshy-heatmap

A heatmap of one entity over time, in three layouts:

- `calendar`: weeks as columns, the days of the week as rows (the GitHub contribution graph), for the last N weeks, N months or the last 365 days.
- `hours`: 7 weekdays by 24 hours, each slot holding the average (or sum, max, min, count) of the readings that fell in it over the last N days. Shows the rhythm of a household: when the heating runs, when power peaks.
- `month`: one row per month, one column per day of the month, for the last N months.

Cells are coloured by a scale: sequential (from a faint to a strong colour, default the Look accent), diverging (two colours around a midpoint) or threshold steps (a list of from and colour). A legend shows the range, a tooltip names the date and the value, today (or the current weekday and hour) is ringed, and a tap on a cell shows its value in a detail line or runs an action. With the full tier the cells fade in column by column and the colours transition when data changes.

```yaml
type: custom:doshy-heatmap
entity: sensor.house_energy_total
```

#### Options

| Key | Default | What it does |
|---|---|---|
| `entity` | required | The entity to draw. A sensor with a `state_class` (measurement, total, total_increasing) works with statistics; any numeric entity works with history. |
| `name` | entity name | The title. Templates work. |
| `icon` | entity icon | The icon next to the title. |
| `mode` | `calendar` | `calendar`, `hours` or `month`. |
| `range` | `months` | Calendar only: `weeks` (Count weeks), `months` (Count months, from the 1st) or `year` (the last 365 days). |
| `count` | `6` | Weeks or months shown (calendar: by `range`, up to 53 weeks or 24 months; month layout: months up to 24). Ignored for `year` and for the hours layout. |
| `days` | `28` | Hours layout only: how many days the averages cover (1 to 365). |
| `week_start` | `monday` | First row of a week: `monday`, `sunday` or `saturday`. |
| `source` | `statistics` | `statistics`: Home Assistant long term statistics (one value per day, hourly for the hours layout; years of data). `history`: the recorder history (about 10 days kept by default unless your recorder keeps more; any entity). |
| `statistic` | `auto` | Statistics only: `mean`, `min`, `max`, `sum`, `state`, `change`. `auto` takes `change` (the amount per day) for energy and water counters (state class total or total_increasing) and `mean` for everything else. |
| `aggregate` | `auto` | History: what one cell holds from all readings of its day (or of its weekday and hour): `mean`, `sum`, `max`, `min`, `count`. `auto` is `mean`, or `count` when `count_state` is set. Statistics are already one value per day: the `statistic` decides. |
| `count_state` | empty | History: count how often the entity entered this state (a door: `on`; a person: `home`). A cell then holds the number of entries that day. Forces `source: history`. |
| `unit` | the entity unit | The unit shown in tooltips and the legend. W and Wh scale to kW and kWh. |
| `decimals` | fitted | Decimals of shown values. Empty: fitted to the size of the value. |
| `scale` | `sequential` | `sequential`, `diverging` or `steps`. `steps` without any step falls back to sequential. |
| `min` | data minimum | The value that gets the low end of the scale (fixes the scale across cards or months). |
| `max` | data maximum | The value that gets the high end. |
| `midpoint` | 0 or the middle | Diverging: the value that gets the neutral colour. Default 0 when the data crosses 0, else the middle of the range. |
| `levels` | `0` | `0`: a smooth gradient. 2 to 9: that many flat colours (the GitHub look is 5; for diverging, that many per side). |
| `curve` | `linear` | `sqrt` or `log` lift the low values when a few cells are far above the rest. |
| `color_high` | accent | Strongest colour. Any CSS colour, `accent`, `accent2`, a theme variable. Diverging default: orange `#ff7a45`. |
| `color_low` | faint accent | Weakest colour. Diverging default: blue `#4a9cff`. |
| `color_mid` | neutral grey | Diverging: the colour at the midpoint. |
| `steps` | none | Steps scale: a list of `from` (number), `color`, optional `label` (legend text). A cell takes the colour of the highest step at or below its value; below the first step it is neutral. |
| `cell_shape` | `square` | `square` or `round` (circles in the calendar, pills in the other layouts). |
| `cell_size` | `0` | Cell size in px. 0 fits the width of the card; a fixed size scrolls sideways when it does not fit. |
| `cell_gap` | `3` | Gap between cells in px. It shrinks by itself before the cells get smaller than 4 px (a 365 day calendar on a phone). |
| `show_legend` | `true` | The legend: the range as a gradient (or the flat swatches of steps and levels), with the midpoint of a diverging scale marked. |
| `show_today` | `true` | The ring on today's cell (hours layout: the current weekday and hour). |
| `show_detail` | `true` | The line under the grid: the peak of the period, or the cell you tapped (tap again to clear). |
| `empty_text` | `No data for this period` | Shown when nothing came back (or the history could not be read). |

#### Elements

| Element | Groups | What it styles |
|---|---|---|
| `cell` | box, visibility, actions | Cells with data. Used: `radius`, `border`, `border_color`, `opacity`, `glow` (the strongest cells glow, at most 60), `visible`, and `tap_action` / `hold_action` / `double_tap_action` (the whole grid runs it). The colour comes from the scale. |
| `cell_empty` | box, visibility | Cells without data (and the loading skeleton). Used: `background` (the fill), `radius`, `border`, `border_color`, `opacity`, `visible` (false hides them). |
| `label_x` | text, visibility | Month names (calendar), hours, days of the month. `font_size`, `color`, `font_weight`, `font_family`, `visible`. |
| `label_y` | text, visibility | Weekday names, month names. Same keys. |
| `legend` | text, box, visibility | The legend row. |
| `tooltip` | text, box | The shared tooltip. `visible: false` turns the tooltips off. |
| `today` | line, anim, visibility | The ring. `color`, `width`, `dash`, `glow`, `animation`, `visible`. |
| `detail` | text, box, visibility | The detail line. |
| `title` | text, icon, visibility, actions | The title and icon. |
| `card` | box, text, anim, visibility | The card surface. |

#### Examples

Minimal, the last year as a GitHub style graph with 5 flat levels:

```yaml
type: custom:doshy-heatmap
entity: sensor.house_energy_total
name: Energy per day
range: year
levels: 5
```

Fine tuned, power by hour and weekday with a diverging scale, round cells and a custom tooltip:

```yaml
type: custom:doshy-heatmap
entity: sensor.house_power
mode: hours
days: 56
source: history
scale: diverging
midpoint: 600
color_low: '#4a9cff'
color_high: '#ff7a45'
curve: sqrt
cell_shape: round
cell_gap: 2
week_start: sunday
unit: W
elements:
  today:
    color: '#ffffff'
    dash: '3 2'
  tooltip:
    background: '#101820'
    font_size: 13
  label_x:
    font_size: 12
  cell:
    tap_action:
      action: more-info
```

Thresholds, and a rule that rings the card red while the entity is high:

```yaml
type: custom:doshy-heatmap
entity: sensor.house_energy_total
name: Daily energy
scale: steps
steps:
  - { from: 0, color: '#2a9d8f', label: low }
  - { from: 25, color: '#e9c46a', label: ok }
  - { from: 35, color: '#f4a261', label: high }
  - { from: 45, color: '#e63946', label: peak }
rules:
  - entity: sensor.house_power
    operator: '>'
    value: 3000
    element: today
    style: { color: '#ff5555', animation: breathe }
```

Counting how often a door opened per day (history):

```yaml
type: custom:doshy-heatmap
entity: binary_sensor.front_door
source: history
count_state: 'on'
range: weeks
count: 8
levels: 5
```

#### Notes and limits

- Cell values: calendar and month cells are local calendar days; a day shifted by daylight saving still has one cell. Home Assistant groups daily statistics by its own time zone: if your browser is in another zone, a few late night readings can land in the neighbouring day.
- Statistics need the entity to have long term statistics (a `state_class`). Entities without them show the empty message; switch to `source: history`.
- History only reaches back as far as your recorder keeps (`purge_keep_days`, 10 by default). A longer calendar shows empty cells before that.
- The data is asked from Home Assistant once, then again every 10 minutes while the card is on screen. Cards offscreen do no work.
- A card in a fixed height cell (sections view) that cannot hold the grid shrinks its cells until it fits; a card in a masonry column grows instead.
- The detail line and tooltips are in English words around the values (`Peak ... on ...`, `No data`); dates and numbers follow the Home Assistant language.

### doshy-timeline

State history swimlanes: one lane per entity, a coloured segment for each state it was in. Doors (open, closed), presence (home, not_home), heating (heat, off), motion, lights, media players, any state. The current state extends to now and updates the moment the entity changes. The window ends at now by default (hour, 6 hours, day or week); drag a lane to pan back in time, use the zoom buttons (or Ctrl or Command plus the wheel, or the arrow keys and plus and minus on a focused lane) to zoom between 5 minutes and 31 days. Hover or touch a segment for the state, when it lasted and for how long. Tap a lane to open more info.

```yaml
type: custom:doshy-timeline
entities:
  - binary_sensor.front_door
  - person.anna
  - climate.living_room
```

#### Options

| Key | Default | What it does |
|---|---|---|
| `entities` | required | One lane per entity (up to 24). A row is an entity id, or an object `{ entity, name, icon, state_colors, state_labels }` for that lane alone. The editor offers the rows as a list. |
| `name` | none | The title. Templates work. |
| `icon` | timeline icon | The icon next to the title. |
| `period` | `day` | `hour`, `6h`, `day` (24 hours) or `week` (7 days), ending now. |
| `zoom` | `true` | Drag to pan, zoom buttons, Ctrl or Command plus wheel, keyboard. `false` fixes the window to the period. |
| `state_colors` | defaults | A colour per state for every lane: `{ open: '#ff5555', heat: orange }`. Values are any CSS colour, `accent`, `accent2`, a theme variable. |
| `state_labels` | Home Assistant wording | The words shown for a state: `{ not_home: Away, on: Open }`. Without it the card asks Home Assistant to word the state for the entity (a door `on` reads Open), else it capitalises the state. |
| `merge_below` | `0` | Seconds: a blip of another state shorter than this is folded into the state before it. 0 keeps every change. Only the current state is never folded. |
| `show_state` | `false` | Show the current state next to the lane name. |
| `show_legend` | `true` | The legend of the states present in the window (up to 10, then `+N`). |
| `lane_height` | `28` | Lane height in px (10 to 96). In a fixed height cell the lanes get lower by themselves until everything fits (not below 12). |
| `lane_gap` | `8` | Gap between lanes in px. |
| `lane_radius` | `8` | Corner radius of the lane in px. |
| `rounded_segments` | `true` | Every segment is rounded. `false`: flat segments inside the rounded lane ends. |
| `label_position` | `auto` | `left`, `top` (the name above the lane) or `auto` (top on a card narrower than 520 px, so phones get the full width for the lanes). |
| `label_width` | `120` | Width of the names column in px, with the names on the left. |

Default colours: `on`, `open`, `home`, `playing` (and other active states: `active`, `detected`, `running`, `charging`, `unlocked`, armed states) use the accent; `off`, `closed`, `not_home`, `idle`, `standby`, `locked`, `paused` and the like are neutral; `unavailable` and `unknown` are hatched. `heat` and `heating` are orange, `cool` and `cooling` blue, `paused` and `unlocked` amber. Any other state (a mode, a number) gets a stable colour of its own from a fixed palette. A colour set in a lane row wins over `state_colors`, which wins over the defaults.

#### Elements

| Element | Groups | What it styles |
|---|---|---|
| `lane` | box, visibility, actions | The lane track (per entity, so rules can restyle one lane). Used: `background`, `radius` (overrides `lane_radius`), `border`, `border_color`, `opacity`, `visible`. Default tap: `more-info` of the lane entity; set `tap_action: { action: none }` to turn it off. |
| `segment` | box, line, visibility | The segments (per entity). Used: `color` (the colour of ACTIVE states in this lane; neutral and hatched states keep theirs), `radius`, `border`, `border_color`, `opacity`, `glow`, `visible`. |
| `label` | text, visibility | The lane name (a template with `text`; `{{ name }}` style). |
| `icon` | icon, visibility | The lane icon (`icon`, `picture`, `color`, `size`). |
| `axis` | text, visibility | The time labels. |
| `grid` | line, visibility | The vertical grid lines at the ticks. |
| `now` | line, anim, visibility | The now marker. `color`, `width`, `dash`, `glow`, `animation`. |
| `legend` | text, box, visibility | The legend row. |
| `tooltip` | text, box | The shared tooltip. `visible: false` turns the tooltips off. |
| `controls` | box, visibility | The zoom buttons. |
| `title` | text, icon, visibility, actions | The title and icon. |
| `card` | box, text, anim, visibility | The card surface. |

#### Examples

Minimal:

```yaml
type: custom:doshy-timeline
entities: [binary_sensor.front_door, person.anna, person.mark]
```

Fine tuned, a week with names on the left, own colours and names, flat segments:

```yaml
type: custom:doshy-timeline
name: Home this week
period: week
label_position: left
label_width: 140
lane_height: 34
rounded_segments: false
merge_below: 120
state_colors: { on: '#ff9d3d', playing: '#c78bff', not_home: '#4aa8ff' }
state_labels: { not_home: Away }
entities:
  - entity: binary_sensor.front_door
    name: Entrance
    icon: mdi:door
    state_colors: { on: '#ff5555', off: '#2a9d8f' }
    state_labels: { on: Open, off: Closed }
  - person.mark
  - media_player.living_room
elements:
  segment: { glow: 20 }
  now: { color: '#ff5555', dash: '4 3' }
```

Rules: a lane takes a red tint while its own entity is on (a rule without `entity` reads the entity of the lane it styles):

```yaml
type: custom:doshy-timeline
entities: [binary_sensor.front_door, light.kitchen]
rules:
  - operator: '='
    value: 'on'
    element: lane
    style: { background: 'rgba(255, 85, 85, 0.18)' }
```

#### Notes and limits

- The history is read once for twice the window (so a first pan does not wait), again when the window leaves what was read, and every 5 minutes while following the clock. The cache of the kit keeps an answer a minute.
- Home Assistant keeps history for `purge_keep_days` (10 by default); the window can pan back up to 400 days but shows nothing before the recorder's start.
- Long histories stay fast: a lane never draws more than one segment per 1.5 px (at most 400); beyond that, time is split into equal bins and each bin shows the state that lasted longest in it. Zoom in to see the blips. Brief changes are always drawn at least a pixel wide.
- Pan by dragging; a vertical swipe still scrolls the page on a touch screen. There is no pinch gesture: use the buttons.
- Entities that do not exist (or whose history is empty) still draw a lane: their current state from when it began.
- Times in tooltips and on the axis use the browser's time zone and 24 hour clock; dates follow the Home Assistant language.
