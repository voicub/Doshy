# Doshy shape cards: pie, bar, radar, treemap

Four native Lovelace cards that turn entity values into shapes. They share one data model, one set of Look aware colours and the element, style, rules and actions model of every Doshy card (see `docs/lovelace-cards.md`). Every part of every card is an element you can style on its own, every colour comes from the Look unless you set one, and animation runs only at the full performance tier (Eco and reduced motion draw everything still).

Source: `src/features/lovelace` (`domain/doshy-{pie,bar,radar,treemap}.spec.ts`, `presentation/doshy-*.element.ts`, pure geometry in `domain/lovelace-shape-*.utils.ts`, tests in `test/features/lovelace/domain/lovelace-shape-*.test.ts`). Try them without Home Assistant: `scripts/lovelace-fake/scenarios/shape.js` (scenarios `pie`, `pie-sunburst`, `pie-attr`, `pie-rules`, `pie-eco`, `pie-states`, `pie-looks`, `bar`, `bar-modes`, `bar-vertical`, `bar-fine`, `bar-eco`, `bar-states`, `bar-looks`, `radar`, `radar-modes`, `radar-fine`, `radar-eco`, `radar-looks`, `treemap`, `treemap-modes`, `treemap-eco`, `treemap-states`, `treemap-looks`).

## Data: rows

All four cards read **rows**. A row is one slice, bar, axis or cell. There are two ways to give them:

1. `entities:` a list of entity ids or row objects (`- sensor.oven_power` is the same as `- entity: sensor.oven_power`). Each row reads the entity state, or its `attribute`, as a number.
2. One `entity:` plus `attribute:` whose attribute holds a map (`{kitchen: 4.8, hall: 2.1}`, the keys become names) or a list (`[3, 4]` or `[{name: Oven, value: 5.4, group: Kitchen, color: '#f80'}]`).

A row can also have a fixed `value:` instead of an entity. Anything that is not a number (unavailable, unknown, text) shows as "no value" and is left out of totals. Units: with no `unit:` set, power rows are converted to W and energy rows to Wh so mixed kW and W add up, and the result is written in the shortest form (`1.48 kW`). With `unit: kW` every row is converted to it (W, kW, MW, Wh, kWh, MWh, C, F convert; other units are left as they are). `decimals:` fixes the decimals of every number.

Colours: a row `color` wins, then rules and element styles, then the palette. The palette is generated from the Look accents (`paletteColors`): the first colour is the accent, the next walk the hue wheel with saturation and lightness taken from both accents, so every one of the 12 looks gives its own set. `palette: mono` uses shades of the accent.

Common options every card has (name, icon, look, theme, performance, templating, height, rules, visibility, tap/hold/double tap actions, `elements:`) are described in `docs/lovelace-cards.md`. `performance: eco` or the reduced motion setting: no draw-in, no transitions, no glow animation.

Empty, loading and unavailable: no rows configured, entities that do not exist yet, entities with no number and a chart whose values are all zero each show one plain sentence instead of an empty chart. A wrong option value is reported as one sentence by the config validator.

### doshy-pie

`type: custom:doshy-pie`

Pie, donut, half donut (gauge style), rose (nightingale) and sunburst (two rings: groups inside, rows outside) charts. A centre that counts up to the total (or the largest slice, or the count), slice labels outside or inside as percent, value, name or name and percent, a legend that hides and shows slices, per slice colours and an "other" bucket for the small ones. Tap a slice: it moves out and the centre shows its name, value and share (tap it again or tap elsewhere to put it back). Hover or touch a slice for a tooltip. The draw-in sweeps around the chart (full tier only), values glide when they change. Rules and element styles can restyle any slice by its own entity state (`element: slice`).

Variants: `pie`, `donut` (default), `half` (a half donut, the centre sits on the baseline), `rose` (equal angles, the radius carries the value; `rose_mode: area` is honest to the eye), `sunburst` (set `group:` on the rows, for example the room; the inner ring is the groups, the legend lists groups and hides a whole group).

**Options**

| Key | Default | What it does |
| --- | --- | --- |
| `entities` |  | Entities. The rows. With none, the attribute rows of the single entity below are used. |
| `entity` |  | Entity with attribute rows. An entity whose attribute (below) holds a map such as {kitchen: 120, hall: 80} or a list of {name, value}. |
| `attribute` |  | Attribute. Read every row from this attribute instead of its state. |
| `unit` |  | Unit. Convert every row to this unit (W, kW, Wh, kWh, MWh, C, F). Empty: power in W and energy in Wh, scaled to read well. |
| `decimals` |  | Decimals. Empty: a sensible number for the size of the value. Range 0..6. |
| `variant` | `donut` | Chart. half: a half donut like a gauge. rose: equal angles, the radius carries the value. sunburst: rooms in the inner ring, their rows in the outer ring (use group). One of: pie, donut, half, rose, sunburst. |
| `sort` | `desc` | Sort slices. One of: desc, asc, none. |
| `inner_radius` | `0.62` | Hole size. Donut, half donut, rose and sunburst: the hole as a share of the radius. Range 0.2..0.9. |
| `start_angle` | `0` | Start angle. Degrees clockwise from the top (pie, donut, rose and sunburst). Range 0..359. |
| `slice_gap` | `2` | Gap between slices (px). Range 0..16. |
| `corner` | `3` | Slice corner radius (px). Range 0..12. |
| `rose_mode` | `area` | Rose radius. area: radius grows with the square root of the value (honest areas). radius: linear. One of: area, radius. |
| `other_min_percent` | `0` | Merge slices under (percent). Slices smaller than this share of the total merge into one "other" slice. 0: off. Range 0..50. |
| `other_top` | `0` | Keep only the top N. Every slice beyond the N largest merges into "other". 0: off. Range 0..40. |
| `other_label` | `Other` | Name of the other slice. |
| `labels` | `outside` | Slice labels. One of: outside, inside, none. |
| `label_content` | `percent` | Label shows. One of: percent, value, name, name_percent. |
| `label_min_percent` | `4` | Hide labels of slices under (percent). Range 0..30. |
| `center` | `total` | Centre shows. The slice you tap replaces it. One of: total, largest, count, none. |
| `center_label` | `Total` | Centre caption. Empty: none. Templates work. |
| `legend` | `auto` | Legend. auto: right on wide cards, below on narrow ones. One of: auto, bottom, right, none. |
| `legend_content` | `percent` | Legend shows. One of: percent, value, none. |
| `legend_toggle` | `true` | Tap the legend to hide a slice. |
| `explode` | `true` | Slice pops out when tapped. |
| `explode_distance` | `9` | Pop out distance (px). Range 2..30. |
| `palette` | `look` | Slice colours. look: hues from the Look accents. mono: shades of the accent. A row colour always wins. One of: look, mono. |
| `max_size` | `340` | Largest chart size (px). Range 120..800. |

**Row fields of `entities`**

| Key | What it does |
| --- | --- |
| `entity` | Entity. |
| `name` | Name. Empty: the entity name. |
| `icon` | Icon. |
| `color` | Colour. Any CSS colour or theme variable. Empty: from the Look palette. |
| `group` | Group. Rows with the same group are drawn together (a room, a floor). |
| `attribute` | Attribute. Read this attribute instead of the state. |
| `value` | Fixed value. A number instead of an entity. |
| `tap_action` | Tap action. Empty: open the entity details. |

**Row fields of `rules`**

| Key | What it does |
| --- | --- |
| `entity` | Entity (default: the card entity). |
| `attribute` | Attribute (empty: the state). |
| `operator` | Test. |
| `value` | Value. For in: a comma separated list. |
| `value2` | Upper value (between). |
| `element` | Element to style. One of: card, title, title_icon, slice, group_slice, track, label, label_line, center_value, center_label, center_detail, legend, legend_item, legend_dot, tooltip, or * for all. |
| `style.color` | Colour. Any CSS colour (#ff8800, rgb(...)), a theme variable (var(--primary-color)), accent, accent2, text, or state (the entity colour). |
| `style.background` | Background. |
| `style.opacity` | Opacity. |
| `style.glow` | Glow. |
| `style.icon` | Icon. |
| `style.text` | Text. |
| `style.animation` | Animation. |
| `style.visible` | Visible. |

**Row fields of `visibility`**

| Key | What it does |
| --- | --- |
| `condition` | Condition. |
| `entity` | Entity. |
| `attribute` | Attribute. |
| `state` | State is. |
| `state_not` | State is not. |
| `above` | Above. |
| `below` | Below. |
| `media_query` | Media query. For example (min-width: 768px) |
| `users` | User ids. Comma separated. |

**Elements**

| Element | What it is | Style groups |
| --- | --- | --- |
| `title` | Title | text, visibility |
| `title_icon` | Title icon | icon, anim, visibility |
| `slice` | Slice | area, line, anim, visibility, actions |
| `group_slice` | Group slice (sunburst inner ring) | area, line, anim, visibility, actions |
| `track` | Track (ring behind the slices) | area, visibility |
| `label` | Slice label | text, visibility |
| `label_line` | Label leader line | line, visibility |
| `center_value` | Centre value | text, anim, visibility |
| `center_label` | Centre caption | text, visibility |
| `center_detail` | Centre detail (tapped slice) | text, visibility |
| `legend` | Legend | box, visibility |
| `legend_item` | Legend item | text, visibility |
| `legend_dot` | Legend dot | area, visibility |
| `tooltip` | Tooltip | text, box |
| `card` | Card surface | box, text, anim, visibility |

**Examples**

Minimal (a stub from the card picker looks like this):

```yaml
type: custom:doshy-pie
name: Power by device
entities:
  - sensor.oven_power
  - sensor.washer_power
  - sensor.office_power
```

Fine tuned: a half donut with the small slices merged, labels inside, a bigger centre in the second accent and a glowing legend dot:

```yaml
type: custom:doshy-pie
name: Where the power goes
variant: half
inner_radius: 0.7
other_min_percent: 5
other_label: Small stuff
labels: inside
legend: bottom
center_label: Now
entities:
  - { entity: sensor.oven_power, name: Oven, color: "#ff7a1a" }
  - sensor.washer_power
  - sensor.office_power
  - sensor.tv_power
  - sensor.lights_power
elements:
  center_value: { color: accent2, font_size: 34 }
  legend_dot: { glow: 40 }
  slice: { gradient: true }
```

Rules and a sunburst of rooms and devices:

```yaml
type: custom:doshy-pie
variant: sunburst
labels: inside
entities:
  - { entity: sensor.oven_power, group: Kitchen }
  - { entity: sensor.fridge_power, group: Kitchen }
  - { entity: sensor.tv_power, group: Living room }
  - { entity: sensor.office_power, group: Office }
rules:
  - { operator: ">", value: 1000, element: slice, style: { color: "#ff3d5a", glow: 60 } }
```

**Notes and limits**

- Each slice is hit tested on its own path; slices under about 1 percent are drawn but their label is hidden (`label_min_percent`).
- The draw-in sweep uses an SVG mask; the smooth change of a slice uses the CSS `d` property, so a browser without it simply jumps to the new value.
- The slice colour of a rule comes from the entity of the row (a row made from an attribute map has no entity of its own: use a row `color`).
- Sunburst shows two levels only (group, row).
- Slices are drawn from positive values; zero and negative values are left out (and so are not in the legend).


### doshy-bar

`type: custom:doshy-bar`

Horizontal or vertical bars. `mode: ranking` sorts largest first, can keep the top N and shows rank numbers; `mode: bullet` draws a thin bar against a target marker on qualitative bands; `mode: progress` runs each bar from its min to its max (0 to 100 by default); a row with `stack:` draws several entities as coloured segments. Rows have an icon, a name, a live value with its unit (inside the bar, at the end or hidden), bar thickness, gap, rounded caps, gradient, glow, optional grid lines and axis. Rules colour a bar by its own value (green, amber, red). Bars grow in (full tier) and glide when the value changes. Tap a row for the entity details, or give a row its own `tap_action`.

**Options**

| Key | Default | What it does |
| --- | --- | --- |
| `entities` |  | Entities. The rows. With none, the attribute rows of the single entity below are used. |
| `entity` |  | Entity with attribute rows. An entity whose attribute (below) holds a map such as {kitchen: 120, hall: 80} or a list of {name, value}. |
| `attribute` |  | Attribute. Read every row from this attribute instead of its state. |
| `unit` |  | Unit. Convert every row to this unit (W, kW, Wh, kWh, MWh, C, F). Empty: power in W and energy in Wh, scaled to read well. |
| `decimals` |  | Decimals. Empty: a sensible number for the size of the value. Range 0..6. |
| `mode` | `bars` | Chart. ranking: sorted with rank numbers. bullet: value against a target on qualitative bands. progress: each bar runs from its min to its max (default 0 to 100). A row with stacked entities draws segments in any mode. One of: bars, ranking, bullet, progress. |
| `layout` | `horizontal` | Direction. One of: horizontal, vertical. |
| `sort` |  | Sort. Empty: none, except ranking, which sorts largest first. One of: none, desc, asc. |
| `top` |  | Show only the top N. 0 or empty: all rows. Range 0..50. |
| `show_rank` |  | Rank numbers. Empty: on for ranking, off otherwise. |
| `min` | `0` | Scale minimum. Bars, ranking, bullet and stacked share one scale from here. |
| `max` |  | Scale maximum. Empty: the largest value rounded up. Progress: 100. |
| `target` |  | Target (all rows). A marker on every bar. A row target wins. |
| `bands` |  | Bullet bands. Bullet: the qualitative ranges behind the bar. Empty: thirds of the scale. |
| `label_layout` | `auto` | Name position. Horizontal bars: auto puts names to the left on wide cards, above on narrow ones. One of: auto, above, left. |
| `value_position` | `end` | Value position. One of: end, inside, none. |
| `show_icon` | `true` | Icons. |
| `show_name` | `true` | Names. |
| `thickness` | `12` | Bar thickness (px). Range 3..64. |
| `gap` | `12` | Gap between rows (px). Range 0..40. |
| `rounded` | `true` | Rounded caps. |
| `grid` | `false` | Grid lines and axis. |
| `chart_height` | `180` | Vertical bar height (px). Range 80..600. |

**Row fields of `entities`**

| Key | What it does |
| --- | --- |
| `entity` | Entity. |
| `name` | Name. Empty: the entity name. |
| `icon` | Icon. |
| `color` | Colour. Any CSS colour or theme variable. Empty: from the Look palette. |
| `attribute` | Attribute. Read this attribute instead of the state. |
| `value` | Fixed value. A number instead of an entity. |
| `target` | Target. |
| `min` | Scale minimum. |
| `max` | Scale maximum. |
| `stack` | Stacked entities. Several entities that add up to this row, drawn as segments. |
| `tap_action` | Tap action. Empty: open the entity details. |

**Row fields of `bands`**

| Key | What it does |
| --- | --- |
| `to` | Up to. |
| `color` | Colour. |

**Row fields of `rules`**

| Key | What it does |
| --- | --- |
| `entity` | Entity (default: the card entity). |
| `attribute` | Attribute (empty: the state). |
| `operator` | Test. |
| `value` | Value. For in: a comma separated list. |
| `value2` | Upper value (between). |
| `element` | Element to style. One of: card, title, title_icon, row, icon, name, rank, track, band, bar, segment, value, target, grid, axis, tooltip, or * for all. |
| `style.color` | Colour. Any CSS colour (#ff8800, rgb(...)), a theme variable (var(--primary-color)), accent, accent2, text, or state (the entity colour). |
| `style.background` | Background. |
| `style.opacity` | Opacity. |
| `style.glow` | Glow. |
| `style.icon` | Icon. |
| `style.text` | Text. |
| `style.animation` | Animation. |
| `style.visible` | Visible. |

**Row fields of `visibility`**

| Key | What it does |
| --- | --- |
| `condition` | Condition. |
| `entity` | Entity. |
| `attribute` | Attribute. |
| `state` | State is. |
| `state_not` | State is not. |
| `above` | Above. |
| `below` | Below. |
| `media_query` | Media query. For example (min-width: 768px) |
| `users` | User ids. Comma separated. |

**Elements**

| Element | What it is | Style groups |
| --- | --- | --- |
| `title` | Title | text, visibility |
| `title_icon` | Title icon | icon, anim, visibility |
| `row` | Row | box, visibility, actions; tap: more-info |
| `icon` | Row icon | icon, anim, visibility |
| `name` | Name | text, visibility |
| `rank` | Rank number | text, box, visibility |
| `track` | Track | box, visibility |
| `band` | Bullet band | area, visibility |
| `bar` | Bar | area, box, anim, visibility |
| `segment` | Stacked segment | area, visibility |
| `value` | Value | text, anim, visibility |
| `target` | Target marker | line, visibility |
| `grid` | Grid line | line, visibility |
| `axis` | Axis label | text, visibility |
| `tooltip` | Tooltip | text, box |
| `card` | Card surface | box, text, anim, visibility |

**Examples**

Minimal:

```yaml
type: custom:doshy-bar
name: Power by device
mode: ranking
top: 5
entities:
  - sensor.oven_power
  - sensor.washer_power
  - sensor.office_power
  - sensor.lights_power
  - sensor.tv_power
  - sensor.fridge_power
```

Progress bars coloured green, amber and red by value, value inside the bar:

```yaml
type: custom:doshy-bar
name: Health
mode: progress
thickness: 18
value_position: inside
entities:
  - { entity: sensor.disk_used, name: Disk, icon: mdi:harddisk }
  - { entity: sensor.cpu_load, name: CPU, icon: mdi:cpu-64-bit }
  - { entity: sensor.mem_used, name: Memory, icon: mdi:memory }
rules:
  - { operator: ">", value: 80, element: bar, style: { color: "#ff4d5e" } }
  - { operator: between, value: 50, value2: 80, element: bar, style: { color: "#ffb02e" } }
  - { operator: "<", value: 50, element: bar, style: { color: "#34d399" } }
```

Bullet chart and stacked bars:

```yaml
type: custom:doshy-bar
name: Energy today against target
mode: bullet
grid: true
max: 8
bands:
  - { to: 3 }
  - { to: 6 }
  - { to: 8 }
entities:
  - { entity: sensor.kitchen_energy, target: 5 }
  - { entity: sensor.living_energy, target: 5 }
---
type: custom:doshy-bar
name: Rooms, split by device
layout: vertical
entities:
  - name: Kitchen
    stack:
      - { entity: sensor.oven_power, name: Oven }
      - sensor.fridge_power
  - name: Living room
    stack: [sensor.tv_power, sensor.lights_power]
```

(The two cards above are separate cards: split the file at the `---`.)

**Notes and limits**

- Values inside the bar need a bar thickness of about 18 px; thinner bars are raised to 18.
- Names go to the left on cards 520 px wide or more and above the bar on narrower ones (`label_layout`).
- Axis labels are drawn for horizontal bars only; vertical bars have grid lines.
- A stacked row is coloured by the Look palette per segment unless a part has its own `color` or the `segment` element sets one; rules on `bar` do not apply to the segments.
- The row entity of a stacked row (for rules and the tap) is its first part.


### doshy-radar

`type: custom:doshy-radar`

A spider chart with 3 to 12 axes (more are cut) and 1 to 4 series. By default one series ("Now") with the axis values, plus a dashed "Target" series when any axis has a `target`. With `series:` you choose: each series reads the axis state, the axis target, an attribute of each axis entity, fixed numbers, or one entity per axis. Filled or outlined, polygon or circle rings, smooth outline, dots, axis lines, values on the rings, labels with the name or name and value, and a legend that hides a series. One common scale (`min`, `max`, or the largest value rounded up), an axis `min`/`max` of its own, or `scale: axis` so axes with different units each use their own largest value. Hover or touch an axis: the tooltip lists every series on it.

**Options**

| Key | Default | What it does |
| --- | --- | --- |
| `entities` |  | Entities. The rows. With none, the attribute rows of the single entity below are used. |
| `entity` |  | Entity with attribute rows. An entity whose attribute (below) holds a map such as {kitchen: 120, hall: 80} or a list of {name, value}. |
| `attribute` |  | Attribute. Read every row from this attribute instead of its state. |
| `unit` |  | Unit. Convert every row to this unit (W, kW, Wh, kWh, MWh, C, F). Empty: power in W and energy in Wh, scaled to read well. |
| `decimals` |  | Decimals. Empty: a sensible number for the size of the value. Range 0..6. |
| `series` |  | Series. 1 to 4. Empty: one series with the axis values, plus a target series when an axis has a target. |
| `min` |  | Scale minimum (all axes). Empty: 0 or the lowest value. |
| `max` |  | Scale maximum (all axes). Empty: the largest value rounded up. An axis max wins. |
| `scale` | `common` | Scale. axis: every axis scales to its own largest value (for axes with different units). One of: common, axis. |
| `shape` | `polygon` | Rings. One of: polygon, circle. |
| `rings` | `4` | Number of rings. Range 1..10. |
| `fill` | `true` | Fill the series. |
| `smooth` | `false` | Smooth outline. |
| `markers` | `true` | Dots on the axes. |
| `show_axes` | `true` | Axis lines. |
| `ring_labels` | `false` | Values on the rings. |
| `labels` | `name` | Axis labels. One of: name, name_value, none. |
| `start_angle` | `0` | Start angle. Degrees clockwise from the top. Range 0..359. |
| `legend` | `auto` | Legend. auto: shown when there is more than one series. One of: auto, always, none. |
| `legend_toggle` | `true` | Tap the legend to hide a series. |
| `max_size` | `380` | Largest chart size (px). Range 160..800. |

**Row fields of `entities`**

| Key | What it does |
| --- | --- |
| `entity` | Entity. |
| `name` | Name. Empty: the entity name. |
| `icon` | Icon. |
| `attribute` | Attribute. Read this attribute instead of the state. |
| `value` | Fixed value. A number instead of an entity. |
| `target` | Target. |
| `min` | Scale minimum. |
| `max` | Scale maximum. |

**Row fields of `series`**

| Key | What it does |
| --- | --- |
| `name` | Name. |
| `color` | Colour. |
| `source` | Values come from. state: the value of each axis entity. target: the target of each axis. attribute: an attribute of each axis entity. values: the numbers below. |
| `attribute` | Attribute. |
| `values` | Fixed values. One number per axis, separated by commas: 80, 60, 70. |
| `entities` | One entity per axis. Instead of the axis entities: the entity for each axis, in axis order. |
| `fill` | Filled. |
| `fill_opacity` | Fill opacity. |
| `dash` | Dash pattern. For example 5 4. |
| `width` | Line width (px). |

**Row fields of `rules`**

| Key | What it does |
| --- | --- |
| `entity` | Entity (default: the card entity). |
| `attribute` | Attribute (empty: the state). |
| `operator` | Test. |
| `value` | Value. For in: a comma separated list. |
| `value2` | Upper value (between). |
| `element` | Element to style. One of: card, title, title_icon, ring, axis, axis_label, ring_label, area, line, marker, legend, legend_item, legend_dot, tooltip, or * for all. |
| `style.color` | Colour. Any CSS colour (#ff8800, rgb(...)), a theme variable (var(--primary-color)), accent, accent2, text, or state (the entity colour). |
| `style.background` | Background. |
| `style.opacity` | Opacity. |
| `style.glow` | Glow. |
| `style.icon` | Icon. |
| `style.text` | Text. |
| `style.animation` | Animation. |
| `style.visible` | Visible. |

**Row fields of `visibility`**

| Key | What it does |
| --- | --- |
| `condition` | Condition. |
| `entity` | Entity. |
| `attribute` | Attribute. |
| `state` | State is. |
| `state_not` | State is not. |
| `above` | Above. |
| `below` | Below. |
| `media_query` | Media query. For example (min-width: 768px) |
| `users` | User ids. Comma separated. |

**Elements**

| Element | What it is | Style groups |
| --- | --- | --- |
| `title` | Title | text, visibility |
| `title_icon` | Title icon | icon, anim, visibility |
| `ring` | Ring | line, area, visibility |
| `axis` | Axis line | line, visibility |
| `axis_label` | Axis label | text, visibility |
| `ring_label` | Ring value label | text, visibility |
| `area` | Series area | area, anim, visibility |
| `line` | Series outline | line, anim, visibility |
| `marker` | Marker dot | line, area, visibility |
| `legend` | Legend | box, visibility |
| `legend_item` | Legend item | text, visibility |
| `legend_dot` | Legend dot | area, visibility |
| `tooltip` | Tooltip | text, box |
| `card` | Card surface | box, text, anim, visibility |

**Examples**

Minimal, six scores with a target of 80:

```yaml
type: custom:doshy-radar
name: Home score
entities:
  - { entity: sensor.score_comfort, max: 100, target: 80 }
  - { entity: sensor.score_air, max: 100, target: 80 }
  - { entity: sensor.score_light, max: 100, target: 80 }
  - { entity: sensor.score_noise, max: 100, target: 80 }
  - { entity: sensor.score_energy, max: 100, target: 80 }
```

Now, target and previous series with their own styling:

```yaml
type: custom:doshy-radar
name: This week and last
shape: circle
rings: 5
ring_labels: true
smooth: true
entities:
  - { entity: sensor.score_comfort, max: 100 }
  - { entity: sensor.score_air, max: 100 }
  - { entity: sensor.score_light, max: 100 }
  - { entity: sensor.score_noise, max: 100 }
series:
  - { name: Now }
  - { name: Last week, source: values, values: "70, 55, 60, 60", dash: "3 3", color: "#ff7ad9" }
elements:
  line: { width: 3, glow: 40 }
  axis_label: { font_size: 13, font_weight: 800 }
```

Axes with different units, each on its own scale, labels with the value:

```yaml
type: custom:doshy-radar
scale: axis
labels: name_value
entities: [sensor.oven_power, sensor.washer_power, sensor.battery_level, sensor.cpu_load]
```

**Notes and limits**

- Fewer than 3 axes shows a sentence asking for more; more than 12 are cut.
- A series entity list needs one entity per axis in axis order; a missing entity is a gap drawn at the centre.
- Tooltips are on the axes (one tooltip per axis lists all series), not on the dots.
- Series unit conversion is not applied across series: use entities with the same unit.


### doshy-treemap

`type: custom:doshy-treemap`

A squarified treemap: the area of a cell is its value, and cells stay as square as the layout allows. `nested: true` frames the rows of a `group` together with the group name. Colour by `row`, by `group` or by `value` (from `color_low` to `color_high`). Cells show an icon, the name, the value and the percent; whatever does not fit a small cell is dropped, never squeezed. Tap a cell for the entity details; hover for a tooltip with value, share and group. Cells fade in one after the other and glide when values change (full tier). The layout always puts the largest first, so there is no sort option.

**Options**

| Key | Default | What it does |
| --- | --- | --- |
| `entities` |  | Entities. The rows. With none, the attribute rows of the single entity below are used. |
| `entity` |  | Entity with attribute rows. An entity whose attribute (below) holds a map such as {kitchen: 120, hall: 80} or a list of {name, value}. |
| `attribute` |  | Attribute. Read every row from this attribute instead of its state. |
| `unit` |  | Unit. Convert every row to this unit (W, kW, Wh, kWh, MWh, C, F). Empty: power in W and energy in Wh, scaled to read well. |
| `decimals` |  | Decimals. Empty: a sensible number for the size of the value. Range 0..6. |
| `nested` | `false` | Nest cells in their group. Rows with the same group sit together in a framed cell with the group name. |
| `color_by` | `row` | Colour by. group: one hue per group. row: a hue per cell. value: from the low colour to the high colour. A row colour always wins. One of: group, row, value. |
| `color_low` |  | Low colour (colour by value). Empty: the accent, darkened. |
| `color_high` |  | High colour (colour by value). Empty: the second accent. |
| `palette` | `look` | Hues. One of: look, mono. |
| `label_content` | `name_value_percent` | Cell text. Parts that do not fit a small cell are dropped, never squeezed. One of: name, name_value, name_percent, name_value_percent. |
| `show_icon` | `true` | Icons in cells. |
| `gap` | `3` | Gap between cells (px). Range 0..20. |
| `corner` | `10` | Cell corner radius (px). Range 0..40. |
| `chart_height` | `280` | Treemap height (px). Range 120..900. |

**Row fields of `entities`**

| Key | What it does |
| --- | --- |
| `entity` | Entity. |
| `name` | Name. Empty: the entity name. |
| `icon` | Icon. |
| `color` | Colour. Any CSS colour or theme variable. Empty: from the Look palette. |
| `group` | Group. Rows with the same group are drawn together (a room, a floor). |
| `attribute` | Attribute. Read this attribute instead of the state. |
| `value` | Fixed value. A number instead of an entity. |
| `tap_action` | Tap action. Empty: open the entity details. |

**Row fields of `rules`**

| Key | What it does |
| --- | --- |
| `entity` | Entity (default: the card entity). |
| `attribute` | Attribute (empty: the state). |
| `operator` | Test. |
| `value` | Value. For in: a comma separated list. |
| `value2` | Upper value (between). |
| `element` | Element to style. One of: card, title, title_icon, cell, icon, name, value, percent, group, group_label, tooltip, or * for all. |
| `style.color` | Colour. Any CSS colour (#ff8800, rgb(...)), a theme variable (var(--primary-color)), accent, accent2, text, or state (the entity colour). |
| `style.background` | Background. |
| `style.opacity` | Opacity. |
| `style.glow` | Glow. |
| `style.icon` | Icon. |
| `style.text` | Text. |
| `style.animation` | Animation. |
| `style.visible` | Visible. |

**Row fields of `visibility`**

| Key | What it does |
| --- | --- |
| `condition` | Condition. |
| `entity` | Entity. |
| `attribute` | Attribute. |
| `state` | State is. |
| `state_not` | State is not. |
| `above` | Above. |
| `below` | Below. |
| `media_query` | Media query. For example (min-width: 768px) |
| `users` | User ids. Comma separated. |

**Elements**

| Element | What it is | Style groups |
| --- | --- | --- |
| `title` | Title | text, visibility |
| `title_icon` | Title icon | icon, anim, visibility |
| `cell` | Cell | area, box, anim, visibility, actions; tap: more-info |
| `icon` | Cell icon | icon, visibility |
| `name` | Cell name | text, visibility |
| `value` | Cell value | text, visibility |
| `percent` | Cell percent | text, visibility |
| `group` | Group frame | box, visibility |
| `group_label` | Group name | text, visibility |
| `tooltip` | Tooltip | text, box |
| `card` | Card surface | box, text, anim, visibility |

**Examples**

Minimal:

```yaml
type: custom:doshy-treemap
name: Power by device
entities:
  - sensor.oven_power
  - sensor.washer_power
  - sensor.office_power
  - sensor.lights_power
```

Rooms and devices, nested, one hue per room:

```yaml
type: custom:doshy-treemap
name: Rooms and devices
nested: true
color_by: group
chart_height: 320
entities:
  - { entity: sensor.oven_power, group: Kitchen }
  - { entity: sensor.fridge_power, group: Kitchen }
  - { entity: sensor.tv_power, group: Living room }
  - { entity: sensor.office_power, group: Office }
```

Colour by value with a rule for the hot spots:

```yaml
type: custom:doshy-treemap
color_by: value
color_low: "#1b3a4b"
color_high: "#4cc9f0"
label_content: name_percent
entities: [sensor.oven_power, sensor.washer_power, sensor.office_power]
rules:
  - { operator: ">", value: 1000, element: cell, style: { color: "#ff3d5a", glow: 50 } }
```

**Notes and limits**

- The layout is recomputed from the card width, so a very narrow card drops labels instead of squeezing text.
- Cells with a value of zero or less are not drawn.
- Group frames and headers appear only when `nested: true`; a group frame too small for its header omits the header.

