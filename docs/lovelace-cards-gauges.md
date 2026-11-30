# Doshy gauge and stat cards: gauge, stat, sparkline, histogram

Four native Lovelace cards for numbers: a gauge in seven styles, the big number tile, compact trend tiles, and the distribution of a sensor. They share the model of every Doshy card (see `docs/lovelace-cards.md`): the Look, the `elements` / `rules` / `visibility` / actions model, Eco and full performance tiers, and the visual editor built from each card's description. This page lists what is specific to these four.

Everything here animates only at the full performance tier (`performance: full`, or `auto` on a device that does not ask for reduced motion): the needle and arcs sweep in and follow changes, numbers count up, the tank wave and bubbles move, bars grow, lines draw. Eco and reduced motion draw the same cards still, with the final values at once.

Options every card has (not repeated below): `name`, `icon` (the heading), `look`, `theme`, `performance`, `height`, `templating`, `elements`, `rules`, `visibility`, `tap_action`, `hold_action`, `double_tap_action`. A tap opens the details (more-info) of the entity unless you set another action. A card level action applies to every element that has no action of its own.

## Reading the number (gauge, stat, sparkline, histogram)

The number comes from the entity state. These options change what is read and how it is shown (the histogram, sparkline and stat apply the same conversion to the history, so the graph and the number agree):

- `attribute`: read an attribute instead of the state (gauge, stat). The history graph still follows the state.
- `value`: a template that gives the number, `{{ states("sensor.a") | float / 10 }}` (gauge, stat). It replaces the state and the attribute for the number shown.
- `convert`: one of `none`, `w_to_kw`, `kw_to_w`, `wh_to_kwh`, `kwh_to_wh`, `c_to_f`, `f_to_c`, `fraction_to_percent`, `percent_to_fraction`, `seconds_to_minutes`, `seconds_to_hours`, `bytes_to_mb`, `bytes_to_gb`. It also changes the unit shown. Then `scale` (multiply) and `offset` (add) are applied. Set `min` and `max` of a gauge in the converted unit.
- `unit`, `decimals`: replace the unit; fix the decimals (empty: 0 from 100 up, 1 from 10 up, else at most 2).
- An `unavailable`, `unknown` or missing entity shows `--` with an empty gauge: no error, no stale number.

## Style rules and thresholds

Every element can be restyled by a rule, for example the arc and the value red above 1000 W:

```yaml
rules:
  - { operator: '>', value: 1000, element: arc, style: { color: '#ff5d5d', glow: 60 } }
  - { operator: '>', value: 1000, element: value, style: { color: '#ff5d5d', animation: pulse } }
```

The stat tile also has a `thresholds` list (see below) for the common case of "from this value up, this colour". Colours given in `elements` or by a rule win over thresholds.

### doshy-gauge

A gauge for any number. `style` picks the shape: `radial` (270 degree arc), `speedometer` (180 degrees, ticks and needle), `half` (a thick 180 degree arc with the value inside), `linear` (a bar, horizontal or vertical), `rings` (one to four concentric activity rings from several entities), `thermometer` (mercury in a glass tube with a scale), `tank` (liquid with a moving wave, for water, battery or fuel).

`type: custom:doshy-gauge`

| Option | Default | What it does |
| --- | --- | --- |
| `entity` | none | The entity (not needed for `rings`). Sensors, input_number, number, and any entity with a numeric attribute. |
| `style` | `radial` | `radial`, `speedometer`, `half`, `linear`, `rings`, `thermometer`, `tank`. |
| `min`, `max` | entity `min` / `max` attribute, else 0 and 100 | The range. An empty or reversed range (min equal to or above max) falls back to 0 to 100. A value outside the range is drawn at the end. |
| `attribute` | none | Read this attribute instead of the state. |
| `value` | none | A template giving the number. |
| `value_map` | none | For entities whose state is a word: rows `{ state, value, label }`. The value is where the word sits on the gauge, the label is shown instead of the number. |
| `convert`, `scale`, `offset`, `unit`, `decimals` | none | See "Reading the number". |
| `color_mode` | `solid` | `solid`: the `arc` element colour. `zone`: the colour of the zone the value is in. `segments`: the zones are drawn as segments of the track (those above the value dimmed) with a pip or the needle on the value. `gradient`: a gradient through the zone colours, revealed up to the value. |
| `zones` | none | Colour zones: rows `{ from, to, color }`. A missing `from` is the end of the previous zone (or the minimum), a missing `to` the start of the next (or the maximum). Zones are clamped to the range and sorted; rows without a colour or width are dropped. With `solid` and `zone` modes the zones also show as a thin band outside the arc. |
| `zone_preset` | `none` | `green-red`, `red-green`, `blue-red`, `green-amber-green`: used when `zones` is empty. A zone mode with no zones and no preset uses `green-red`. |
| `target` | none | A marker at this value. |
| `markers` | none | More markers: rows `{ value, label, color }`. |
| `extremes` | `none` | `day`, `week` or `month`: markers at the lowest and highest value of that period (reads the history, refreshed every 5 minutes). |
| `rings` | none | `rings` style: one to four rows `{ entity, name, icon, color, min, max, unit, decimals }`, outermost first; a row may be a plain entity id. The icons and values go in the centre, the names in a legend under the rings. Tapping a ring or its name opens that entity. |
| `orientation` | `horizontal` | `linear` style: `horizontal` or `vertical`. |
| `needle` | on for `speedometer`, else off | Draw a needle (radial, speedometer, half). |
| `show_ticks` | on for `speedometer`, `linear`, `thermometer`, `tank` | Small and big ticks. |
| `show_tick_labels` | false | Numbers at the big ticks. |
| `tick_count` | 5 | About how many big ticks (2 to 20), at round numbers. |
| `minor_ticks` | 4 | Small ticks between two big ones (0 to 9). |
| `show_value` | true | The centre number. |
| `show_label` | true | The title row (icon and name). |
| `show_limits` | false | The minimum and maximum at the ends. |
| `label` | entity name | The title (`name` does the same). Templates work. |
| `secondary` | none | A second line under the value (a template). |
| `rounded` | true | Round caps and corners. |
| `thickness` | by style | Arc, bar or ring thickness. Radial family and rings: in gauge units (the drawing is 200 wide); linear: px. |
| `animate_value` | true | Count up the number (full tier). |

Elements (`elements.<id>`): `track` (line), `arc` (line, anim: the value arc, the linear bar), `zone` (line: zone segments and band), `ticks` (line), `tick_labels` (text), `needle` (area, anim: the needle, the pip in segments mode, the linear pip), `hub` (area, line: the needle hub, `width` is its radius), `value` (text, anim, actions), `unit` (text), `label` (text), `secondary` (text), `limits` (text), `target` (line, anim), `marker` (line, text: other markers and the extremes), `ring` (line, anim, actions: the rings, rules can use a ring entity), `wave` (area, anim: the liquid of the tank and the mercury), `glass` (line, area: the glass of the tank and the thermometer), `icon` (icon, anim, actions), `card`.

Sizes of the radial, rings, thermometer and tank drawings are in gauge units: the whole drawing is 200 to 230 units wide and scales to the card, so `font_size: 40` on `value` is the same proportion at any card size. The `linear` style is HTML, so its `font_size` and `width` are real pixels.

Minimal:

```yaml
type: custom:doshy-gauge
entity: sensor.battery_level
```

Fine tuned (speedometer in kW with zones, a target and the day's extremes):

```yaml
type: custom:doshy-gauge
entity: sensor.power_now
style: speedometer
convert: w_to_kw
min: 0
max: 4
decimals: 2
show_tick_labels: true
color_mode: gradient
zone_preset: blue-red
target: 3
extremes: day
elements:
  needle: { color: accent2, glow: 50 }
  value: { font_size: 30, font_weight: 800 }
```

Activity rings and a tank:

```yaml
type: custom:doshy-gauge
style: rings
rings:
  - { entity: sensor.battery_level, name: Battery, icon: 'mdi:battery' }
  - { entity: sensor.power_now, name: Power, min: 0, max: 3000, color: '#ffb020' }
  - sensor.living_humidity
---
type: custom:doshy-gauge
entity: sensor.battery_level
style: tank
color_mode: zone
zone_preset: red-green
show_tick_labels: true
elements:
  glass: { color: '#9ad' }
```

Notes and limits: the thermometer and tank mark `segments` and `zone` modes by the zone colour of the liquid; a gradient is fixed to the scale (the liquid reveals it, it does not stretch). Rings colour per ring (`color`), the zone modes do not apply to rings. The extremes read the state history, not an attribute. In `gradient` mode the value colour blends between the stops for hex and rgb colours only; a CSS variable colour switches at the half way point.

### doshy-stat

The big number tile: a count-up value with its unit, a label and icon, the change against an earlier period (arrow, colour, percent), a sparkline or area graph behind or beside the number, min, max and average chips, and thresholds that recolour it.

`type: custom:doshy-stat`

| Option | Default | What it does |
| --- | --- | --- |
| `entity` | none (required) | The entity. |
| `layout` | `vertical` | `vertical`: icon and label, the number, the graph behind the lower part. `horizontal`: an icon bubble, the number and a small graph at the right. `wide`: the number left, the graph in the right half. `hero`: a huge centred number with the graph behind everything. |
| `label` | entity name | The label (`name` does the same). Templates work. |
| `secondary` | none | A second line (a template). |
| `attribute`, `value`, `convert`, `scale`, `offset`, `unit`, `decimals` | none | See "Reading the number". |
| `graph` | `area` | `none`, `line`, `area`, `bars`, `dots`. |
| `period` | `day` | `hour`, `day`, `week`, `month`: the window of the graph, the change and the chips. |
| `source` | `auto` | `auto`: the history for `hour` and `day`, the long term statistics (hourly means, lighter) for `week` and `month`, and the history for entities without statistics. `history` or `statistics` force one. |
| `delta` | `none` | `previous`: compared with the value one period ago. `average`: compared with the average of the period. Shown as an arrow, the change and "vs 24 h ago" in a pill. |
| `delta_format` | `percent` | `value`, `percent` or `both` (`+0.7 (+3.2%)`). A change under a thousandth counts as flat; a zero base has no percent and shows the value. |
| `delta_good` | `neutral` | What a rise means: `good` (rises green, falls red), `bad` (the other way), `neutral` (one colour). |
| `chips` | none | Any of `min`, `max`, `avg` over the period. |
| `thresholds` | none | Rows `{ value, color, icon }`: from that value up, the colour (and icon) applies. The highest reached wins; below the first, nothing changes. |
| `threshold_targets` | `value`, `icon`, `graph` | Which parts thresholds recolour: any of `value`, `icon`, `graph`, `delta`. |
| `show_icon`, `show_label` | true | Icon and label. |
| `show_last` | true | A dot (with a ring at the full tier) on the last point. |
| `show_extremes` | false | Dots on the lowest and highest point of the graph. |
| `smooth` | true | A smooth line instead of straight segments. |
| `animate_value` | true | Count up the number. |

Elements: `icon` (icon, anim, actions), `label` (text), `value` (text, anim, actions), `unit` (text), `delta` (text, box: the pill and arrow), `secondary` (text), `chip` (text, box), `graph` (box: the graph's container, use `visible` or `opacity`), `line`, `area` (fill, gradient, gradient_to), `bars`, `dots`, `last`, `min`, `max`, `tooltip` (box, text), `card`.

Hovering or touching the graph shows a crosshair and a tooltip with the value and the time.

Minimal:

```yaml
type: custom:doshy-stat
entity: sensor.living_temperature
```

Fine tuned (energy in kW, change against the average, thresholds):

```yaml
type: custom:doshy-stat
entity: sensor.power_now
layout: wide
convert: w_to_kw
decimals: 2
delta: average
delta_good: bad
secondary: Right now
chips: [max]
thresholds:
  - { value: 0, color: '#3ddc84' }
  - { value: 1, color: '#ffb020', icon: 'mdi:flash-alert' }
  - { value: 2, color: '#ff5d5d' }
```

With rules and element styling:

```yaml
type: custom:doshy-stat
entity: sensor.power_now
layout: hero
graph: bars
rules:
  - { operator: '>', value: 2000, element: icon, style: { color: '#ff5d5d', animation: breathe } }
elements:
  value: { font_size: 64, color: accent2 }
  bars: { fill: 0.6 }
```

### doshy-sparkline

Compact trend tiles. One entity makes one tile; an `entities` list makes a grid of tiles (a stat wall). All entities are read with one history request, so a wall of twenty tiles costs the same as one.

`type: custom:doshy-sparkline`

| Option | Default | What it does |
| --- | --- | --- |
| `entity` | none | One tile. Leave empty when you list `entities`. |
| `entities` | none | The tiles: a list of rows `{ entity, name, icon, color, unit }`; a row may be a plain entity id. Rows without a `color` take colours from a palette. |
| `variant` | `tile` | `tile`: icon and name, the value and a graph under it. `wall`: compact, the graph behind the number. |
| `columns` | 1 for one tile; else 2, or 3 when the card is 640 px or wider | Tiles per row, 1 to 6. |
| `mode` | `area` | `line`, `area`, `bars`, `dots`. |
| `period` | `day` | `hour`, `day`, `week`, `month`. |
| `source` | `auto` | As for the stat tile. |
| `convert`, `scale`, `offset`, `decimals` | none | See "Reading the number". Applied to every tile. |
| `graph_height` | 56 | Graph height in px (`tile` variant), 20 to 300. |
| `show_icon`, `show_label`, `show_value` | true | Parts of a tile. |
| `show_last` | true | A dot on the last point. |
| `show_extremes` | false | Dots on the lowest and highest point. |
| `smooth` | true | A smooth line. |
| `zero_base` | false | Start the scale at zero (always for `bars`). |
| `animate_value` | true | Count up the numbers. |

Elements: `tile` (box, anim, actions: each tile is tappable, the tap opens that entity; rules apply per tile entity), `icon`, `label`, `value`, `unit`, `line`, `area`, `bars`, `dots`, `last`, `min`, `max`, `tooltip`, `card`. A rule without `entity` is tested against the entity of each tile, so one rule restyles every tile by its own state; a rule with `entity` tests that entity for all tiles.

Hovering or touching a tile shows a crosshair and a tooltip with the value and time.

Minimal:

```yaml
type: custom:doshy-sparkline
entity: sensor.living_temperature
```

A stat wall:

```yaml
type: custom:doshy-sparkline
variant: wall
columns: 3
period: week
mode: line
entities:
  - sensor.living_temperature
  - { entity: sensor.living_humidity, name: Humidity, icon: 'mdi:water-percent' }
  - { entity: sensor.power_now, color: '#ffb020' }
  - sensor.solar_power
  - sensor.outside_temperature
  - sensor.co2
```

Fine tuned (bars in kW starting at zero):

```yaml
type: custom:doshy-sparkline
entity: sensor.power_now
mode: bars
period: week
convert: w_to_kw
zero_base: true
graph_height: 90
elements:
  bars: { color: accent2 }
  tile: { radius: 20 }
```

### doshy-histogram

How often each value happened over a period (`mode: histogram`), or the average for each hour of the day (`mode: day_profile`, 24 bars).

`type: custom:doshy-histogram`

| Option | Default | What it does |
| --- | --- | --- |
| `entity` | none (required) | A numeric sensor. |
| `mode` | `histogram` | `histogram` or `day_profile`. |
| `period` | `day` (`week` for the profile) | `hour`, `day`, `week`, `month`. |
| `source` | `auto` | As for the stat tile. For the day profile, long periods use the hourly statistics. With statistics the data are hourly means, so the histogram shows the distribution of hourly means. |
| `bin_mode` | `auto` | `auto`: 5 to 40 bars (Freedman-Diaconis) with round edges. `count`: `bin_count` bars. `width`: bars `bin_width` wide, aligned to multiples of the width. At most 200 bars. |
| `bin_count` | 12 | Number of bars for `count`. |
| `bin_width` | none | Bar width for `width`, in the unit of the sensor. |
| `min`, `max` | none | Ignore readings below or above (also sets the ends of the bars). |
| `convert`, `scale`, `offset`, `unit`, `decimals` | none | See "Reading the number". |
| `zones` | none | Colour the bars by value: rows `{ from, to, color }`; a bar takes the colour of the zone its middle is in (the profile uses the hour average). |
| `show_mean` | true | The mean: a solid line (histogram) or a dashed average line (profile). |
| `show_median` | true | The median, a dashed line (histogram). |
| `show_extremes` | false | Marks at the minimum and maximum (histogram). |
| `show_cumulative` | false | A cumulative line, the share of readings up to each value, with a 0 to 100 percent scale on the right (histogram). |
| `show_curve` | false | A normal curve with the mean and spread of the data, scaled to the bars (histogram). |
| `show_range` | false | A thin line from the lowest to the highest reading of each hour (profile). |
| `zero_base` | true | Start the scale at zero (profile). |
| `show_axis`, `show_grid` | true | Axes and grid lines. |
| `show_values` | false | The count above each bar that is wide enough. |
| `show_legend` | true | Chips with the mean, median, extremes and the number of readings. |
| `show_icon`, `show_label` | true | The title row. |
| `chart_height` | 180 | Chart height in px, 80 to 600 (the chart takes more when the card is taller). |

Elements: `bars` (area, box, anim: `radius` rounds the bars, `fill` is their opacity), `bar_now` (area: the bar of the current hour in the profile), `mean`, `median`, `extremes` (line: min and max marks and the profile range lines), `curve`, `cumulative`, `axis` (text, line), `grid` (line), `values` (text), `legend` (text, box), `label`, `icon`, `tooltip`, `card`.

Hovering or touching a bar shows its range and count (histogram) or the hour, the average, the range and the number of readings (profile).

Minimal:

```yaml
type: custom:doshy-histogram
entity: sensor.living_temperature
```

Fine tuned (comfort zones, bell curve and cumulative line):

```yaml
type: custom:doshy-histogram
entity: sensor.living_humidity
period: month
bin_mode: count
bin_count: 20
show_curve: true
show_cumulative: true
zones:
  - { to: 40, color: '#ffb020' }
  - { to: 60, color: '#3ddc84' }
  - { to: 100, color: '#4aa8ff' }
```

The average day of the solar power:

```yaml
type: custom:doshy-histogram
entity: sensor.solar_power
mode: day_profile
period: month
show_range: true
convert: w_to_kw
elements:
  bar_now: { color: '#ffb020' }
```

## What only a real Home Assistant can confirm

The history and statistics answers (the shapes the cards read are the documented ones and are covered by the fake page), icon rendering with `ha-state-icon`, the sections view grid sizes, and touch behaviour of the hover tooltip on a phone.
