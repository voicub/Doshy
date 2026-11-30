# Doshy charts: doshy-chart

The chart card: line, area, step, spline, bar, stacked, grouped and scatter charts of Home Assistant history and long-term statistics, with two value axes, min and max bands, threshold and target lines, annotations, compare to the previous period, zoom and pan, a period switcher and a legend that hides series. It reads the `hass` object directly (no iframe, no extra integration) and shares the model of every Doshy card: Look, `elements`, `rules`, `visibility`, performance tiers (see `docs/lovelace-cards.md`).

Everything animates only at the full performance tier (`performance: full`, or `auto` on a device that does not ask for reduced motion): lines draw in, fills fade in, bars grow. Eco and reduced motion draw the chart still, without glow filters. The card never runs a timer faster than 30 seconds.

Options every card has (not repeated below): `name`, `icon` (the heading), `look`, `theme`, `performance`, `height`, `templating`, `elements`, `rules`, `visibility`, `tap_action`, `hold_action`, `double_tap_action`.

## doshy-chart

`type: custom:doshy-chart` is the Lovelace card type, so the chart's own type is the key `chart_type`.

### doshy-chart: options

`type: custom:doshy-chart`

| Option | Default | What it does |
| --- | --- | --- |
| `entity` | none | One series without the `series` list. Ignored when `series` has rows. A new card from the picker gets a temperature sensor. |
| `series` | none | The series, up to 12 (more are ignored, the card says so). Rows are described below. A row may be a plain entity id in YAML. |
| `chart_type` | `area` | `line`, `area`, `step`, `spline`, `bar`, `stacked_bar`, `stacked_area`, `grouped_bar`, `scatter`. A series row can override it. |
| `period` | `day` | The window shown first: `hour`, `day`, `week`, `month`, `year`. These are rolling windows ending now (1 hour, 24 hours, 7 days, 30 days, 365 days). |
| `periods` | all five | Which chips the switcher offers (the shown period is always among them). |
| `show_periods` | true | The period chips. Off: the card shows only `period` (a reset chip still appears while zoomed). |
| `source` | `auto` | `auto`: history for `hour`, `day` and `week`, long-term statistics for `month` and `year`. `history` or `statistics` force it. A series with an `attribute` always uses history. |
| `stacked` | false | Stack bars and areas (the same as `stacked_bar` and `stacked_area`). Stacks are per axis and per shape. Negative values add nothing to a stack. |
| `smooth` | false | Smooth lines and areas as monotone curves that never overshoot (a power curve stays above zero). |
| `compare` | false | Also draw the period before (the 24 hours before, the week before...) dashed and faded, moved onto the current one. Bars get a dashed outline. Not drawn for stacks. |
| `show_legend` | on with more than one series | The legend: a swatch, the name and the latest value of every series. A click hides or shows the series (the axes re-fit). |
| `show_axes` | true | Tick labels and units. Each axis can also be hidden with its element. |
| `show_grid` | true | Horizontal grid lines at the ticks of the left axis (the right one when there is no left axis). |
| `grid_vertical` | false | Vertical grid lines at the time ticks too. |
| `markers` | `last` | `none`, `last` (a dot with a halo on the latest value), `all` (a dot on every point, up to 120 points per series). A series `show_marker` overrides it. |
| `value_labels` | `none` | `last`: the latest value; `extremes`: the lowest and highest drawn value of each series. Styled by `labels`. |
| `zoom` | true | Drag to zoom, wheel and pinch, double tap to reset (see "Zoom and touch"). |
| `animate` | true | Draw in, fade in and grow at the full tier. Off: never. |
| `y_min`, `y_max` | from the data | Limits of the left axis. A limit that would flip the range is ignored. |
| `y2_min`, `y2_max` | from the data | Limits of the right axis. |
| `y_zero` | on for bars and stacks, off for lines | Keep 0 inside the axis range. |
| `decimals` | from the tick step | Decimals on tick labels and in the tooltip. |
| `downsample` | `lttb` | How a series with more points than the width can draw is reduced (about one point per two pixels, at most 600): `lttb` keeps the shape, `minmax` keeps every spike (use it for power), `none` draws everything. |
| `split_gaps` | true | Break lines where the data has a gap (more than ten times the usual step, at least 15 minutes). `unavailable` and `unknown` readings are dropped, so they show as gaps. |
| `thresholds` | none | Lines at a value. Rows below. |
| `annotations` | none | Markers at a time or value. Rows below. |

#### Series rows (`series`)

| Key | Default | What it does |
| --- | --- | --- |
| `entity` | required | The entity (any sensor with a number). Long-term statistics use the same id. |
| `name` | the friendly name | The legend and tooltip name. |
| `type` | the chart type | `line`, `area`, `step`, `spline`, `bar`, `scatter`: mix bars and lines in one chart. |
| `axis` | `auto` | `auto`: series with the same unit share the left axis, a second unit gets the right axis, a third unit is not drawn and the card says which. `left` and `right` force it (an axis with two units is flagged). |
| `color` | the palette | Any CSS colour, a theme variable, `accent`, `accent2`. The default palette starts with the Look's two accents. A row colour beats the `line` and `bar` elements and rules. |
| `width` | 2 | Line width in px. |
| `dash` | solid | SVG dashes, `6 4`. A dashed line does not draw in. |
| `fill` | the `area` element | Fill opacity, 0 to 1. A `step` or `line` series with a fill above 0 draws an area. |
| `gradient` | true | Fade the fill out. |
| `glow` | 0 | A glow around the line, 0 to 100 (full tier only). |
| `opacity` | 1 | Opacity of the series. |
| `attribute` | the state | Chart this attribute, for example `current_temperature`. History only. |
| `aggregate` | `mean` | Statistics: which value of each period, `mean`, `min`, `max`, `sum`, `change` (the rise in the period, for energy), `last` (the state). Without it a statistic that has no mean (a total) uses `change`, then the state. History: how readings are grouped into the period's buckets (bars always are, lines only when set). |
| `unit` | the entity unit | Convert to this unit: W, kW, MW, Wh, kWh, MWh, and Celsius and Fahrenheit. A unit that cannot be converted is noted and the series stays as it is. |
| `hidden` | false | Hidden until the legend shows it. |
| `show_marker` | from `markers` | `true`: a dot on every point, `false`: none, not even the last. |
| `show_min_max` | false | A faint band between the lowest and highest reading of every bucket (statistics `min` and `max`, or the minimum and maximum of each history bucket). The line is the mean. Lines and areas only. |

#### Thresholds and targets (`thresholds`)

Rows: `value` (required), `axis` (`left`, `right`), `label`, `color`, `dash`, `width`, `zone` (`none`, `above`, `below`: shade that side of the line), `zone_color`, `zone_opacity` (0 to 1, default 0.1). A threshold extends the axis range so it is always visible, unless `y_min` or `y_max` cut it off.

#### Annotations (`annotations`)

Rows: `time`, `value`, `axis`, `text`, `color`, `dash`. A `time` alone is a vertical marker with its text at the top. A `time` and a `value` is a dot with a callout. A `value` alone is a label at that height. A time is ISO text (`2026-03-01T08:00`), epoch seconds or milliseconds, `now`, or relative: `-6h`, `-30m`, `-2d`, `-1w`. Annotations outside the shown window are not drawn.

### doshy-chart: elements

Every part is an element: restyle it in `elements.<id>`, or by state with `rules`. Colours and widths set here are the defaults of every series; a series row beats them.

| Element | Groups | What it is |
| --- | --- | --- |
| `icon` | icon, visibility | The heading icon (shown when `icon` is set). |
| `title` | text, visibility | The heading text. Empty `name` with one series: that entity's name. |
| `period` | text, box, visibility | The period chips (and the reset zoom chip). |
| `axis_x` | text, line, visibility | The time axis: tick labels and its baseline. |
| `axis_y` | text, line, visibility | The left axis: tick labels and unit. A `width` also draws the axis line. |
| `axis_y2` | text, line, visibility | The right axis. |
| `grid` | line, visibility | The grid lines (colour, width, dash). |
| `labels` | text, visibility | The base text style of every tick label and value label (the axes refine it). |
| `line` | line, visibility | Series lines (colour, width, dash, glow). |
| `area` | area, visibility | Area fills (opacity, fade, end colour). |
| `bar` | line, area, box, visibility | Bars: `width` is the widest a bar gets, `radius` rounds its end, `fill` and `gradient` the fill. |
| `marker` | icon, line, anim, visibility | Dots: `size` is the diameter, `color`, and `animation` of the halo on the last value (default `breathe`). |
| `band` | area, visibility | Min and max bands. |
| `threshold` | line, text, visibility | Threshold lines and their labels. |
| `annotation` | line, text, visibility | Annotation markers and their text. |
| `crosshair` | line, visibility | The line that follows the pointer. |
| `tooltip` | text, box, visibility | The tooltip box. |
| `legend` | text, box, visibility | The legend row. |

The `card` element styles the card surface. Element styles for series elements (`line`, `area`, `bar`, `marker`, `band`) also follow `rules` that match the series' entity, so a line can turn red above a value:

```yaml
rules:
  - { operator: '>', value: 1000, element: line, style: { color: '#ff5555', glow: 40 } }
```

### Data, periods and units

- `hour`, `day` and `week` read `history/history_during_period` (states only, cached for a minute); `month` and `year` read `recorder/statistics_during_period` (5 minute, hourly, daily or weekly buckets, cached for five minutes). Changing the period fetches again; the card asks again after a minute for an hour, two minutes for a day, ten minutes for a week, half an hour for a month and an hour for a year.
- Bars from history are buckets of the period: 5 minutes for an hour, 30 minutes for a day, 6 hours for a week.
- A series with more points than the plot can show is reduced when drawn (`downsample`), and again from the full data when you zoom, so a zoomed view has full detail.
- Statistics exist only for sensors with a `state_class`. A sensor without them shows a note that says so; use `source: history`.
- Axes: the unit of a series is the entity's `unit_of_measurement` (or its `unit` after conversion). Series with the same unit share an axis.

### Zoom and touch

- Mouse: hover for the crosshair and a tooltip with every series at the nearest point (value, unit, time); drag across the plot to zoom to that range; while zoomed, drag pans (Shift and drag zooms to a new range); Ctrl or Cmd with the wheel (and a trackpad pinch) zooms around the pointer; Shift with the wheel pans while zoomed; double click, the Reset zoom chip, `0` or `Escape` reset.
- Touch: a finger on the plot shows the crosshair and tooltip (it stays for a moment); vertical swipes still scroll the page; two fingers pinch and pan; a double tap resets.
- Keyboard: the plot takes focus; Left and Right move the crosshair point by point, Home and End jump, plus and minus zoom, Shift with the arrows pans, `0` resets.
- A data refresh keeps the zoom; changing the period resets it.

### doshy-chart: examples

Minimal, a card from the picker:

```yaml
type: custom:doshy-chart
entity: sensor.living_temperature
```

Fine tuned: a dual axis comparison with a band, a target and an annotation, in the last week:

```yaml
type: custom:doshy-chart
name: Living room
period: week
chart_type: spline
compare: true
series:
  - entity: sensor.living_temperature
    name: Temperature
    show_min_max: true
    color: '#38bdf8'
    glow: 40
  - entity: sensor.living_humidity
    name: Humidity
    axis: right
    type: line
    dash: '6 4'
    fill: 0
thresholds:
  - { value: 22, label: Too warm, color: '#ff6b6b', zone: above }
annotations:
  - { time: -30h, text: Window opened, color: '#fbbf24' }
elements:
  grid: { dash: '2 6' }
  axis_y: { color: '#38bdf8' }
  tooltip: { radius: 4 }
```

Energy: stacked bars per day from long-term statistics, kWh converted from Wh, and a rule:

```yaml
type: custom:doshy-chart
name: Energy per day
chart_type: stacked_bar
period: month
series:
  - { entity: sensor.heat_pump_energy, name: Heat pump, aggregate: change }
  - { entity: sensor.dryer_energy, name: Dryer, aggregate: change }
  - { entity: sensor.ev_energy, name: EV, aggregate: change, unit: kWh }
elements:
  bar: { radius: 5 }
rules:
  - { entity: sensor.ev_power, operator: '>', value: 1000, element: marker, style: { color: '#34d399' } }
```

Power with spikes kept: `minmax` reduction and 12 hours of 5 second data:

```yaml
type: custom:doshy-chart
entity: sensor.power_now
chart_type: line
downsample: minmax
period: day
y_min: 0
```

### doshy-chart: notes and limits

- Up to 12 series; the first twelve rows are drawn. Colours repeat the palette after the Look's accents, so two series never share a colour.
- The card does not append the live state to the history: the latest point is the last history or statistics value, refreshed on the schedule above.
- Stacked areas sample every series on a common grid (at most 240 steps); a series without data in a step adds nothing there.
- Pinch zoom and wheel zoom were tested with synthetic events in a fake Lovelace page; real touch behaviour (the browser's own pinch handling inside a scrolling dashboard) needs a real Home Assistant to confirm.
- Glow uses an SVG drop shadow filter: it is off at Eco and at reduced motion.
