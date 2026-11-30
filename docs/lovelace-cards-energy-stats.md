# Energy statistics cards

Two Home Assistant Lovelace cards that turn your long-term energy statistics into pictures: `doshy-energy-bars` (bars per hour, day or month with self-sufficiency rings, totals, cost and CO2) and `doshy-energy-sankey` (a Sankey diagram of where the energy came from and where it went). Both read the statistics of the recorder (`recorder/statistics_during_period`), look like Doshy through the Look system (12 presets, palette, card styles), animate only at the full performance tier and draw still under Eco and reduced motion. The common options of every Doshy card (`name`, `icon`, `look`, `performance`, `theme`, `templating`, `height`, `elements`, `rules`, `visibility`, `tap_action`, `hold_action`, `double_tap_action`) are explained in [lovelace-cards.md](lovelace-cards.md#the-config-model); this page lists what these two cards add.

Both cards need nothing to start: `type: custom:doshy-energy-bars` reads your Energy dashboard preferences and shows today.

## Where the energy comes from

`source` chooses it, group by group (solar, grid import, grid export, battery discharge, battery charge, devices):

| `source` | What is used |
| --- | --- |
| `auto` (default) | The lists you fill in on the card; for every group you left empty, the Energy dashboard preferences |
| `energy_dashboard` | Only the Energy dashboard preferences (`energy/get_prefs`, the older and the current shapes) |
| `manual` | Only the lists on the card. Nothing is read from the Energy dashboard, not even the prices |

The lists hold statistic ids, normally entity ids of sensors with `state_class: total_increasing` (or `total`) in Wh, kWh, MWh or GWh. Units are converted to kWh from the recorder's metadata (or the entity's own unit). A device that the dashboard marks as included in another device is left out, so nothing counts twice.

## How the numbers are made

- A period is a calendar period in the viewer's time zone: a day (24 hourly bars, 23 or 25 on a clock change day), a week (7 days, starting on `first_weekday`), a month (its days) or a year (12 months).
- Every bar is read from the `change` of the statistics row; without it from the difference of the running `sum`; without that from the raw meter `state`. Negative steps never count as energy. A raw meter that restarts from zero (a drop to below 10 percent of its last reading) counts what it measured since the restart; a smaller dip counts nothing.
- Home use of a bucket = grid import + solar + battery discharge - export - battery charge (never below 0).
- The flows of a bucket: what the grid delivered goes to the home first (it is measured), solar covers the rest of the home, then charges the battery, then is exported; the battery covers what is still missing, then exports. Every bucket is allocated on its own and the buckets are added up, so a sunny noon and a dark evening do not hide each other.
- Self-sufficiency = (solar to home + battery to home) / home use. Self-consumption = (solar to home + solar to battery) / solar production.
- Cost = grid import x buy price - grid export x sell price. The price is the card's `price_entity` (its state now), else its fixed `price`, else the Energy dashboard price (entity or number). It is one price for the whole period, not a tariff history.
- CO2 = grid import x grams per kWh (`co2_entity` state now, a `kg` unit is converted, else `co2_factor`). The tooltip also shows what solar avoided.
- The comparison chip compares with the previous period like for like: while the current period is running, both are cut after the buckets that have ended.

### doshy-energy-bars

Consumption and production bars with a period switch (Day, Week, Month, Year), previous and next, a Today button, a tap on a bar to zoom (a year bar opens its month, a month or week bar its day), a tooltip per bar, a legend that hides series, self-sufficiency and self-consumption rings that animate, totals, cost, CO2 and a comparison chip. On a finger the first tap on a bar shows the tooltip and the second zooms. Series are drawn stacked as `import`, `solar`, `battery` above the line and `export`, battery charge below it.

`type: custom:doshy-energy-bars`

#### Options of doshy-energy-bars

| Key | Default | What it does |
| --- | --- | --- |
| `name` | Energy | The title. Templates work |
| `icon` | `mdi:lightning-bolt` | The icon in front of the title |
| `period` | `day` | The period shown first: `day`, `week`, `month`, `year` |
| `periods` | all four | Which periods the switcher offers (a list); one period hides the switcher |
| `first_weekday` | `monday` | Week starts on `monday`, `sunday` or `saturday` |
| `source` | `auto` | `auto`, `energy_dashboard` or `manual` (see above) |
| `solar_entities` | none | Energy statistics of solar production |
| `grid_import_entities` | none | Energy bought from the grid |
| `grid_export_entities` | none | Energy sent to the grid |
| `battery_out_entities` | none | Battery discharge |
| `battery_in_entities` | none | Battery charge |
| `device_entities` | none | Devices: entity ids or rows `{ entity, name }` |
| `mode` | `stacked` | `stacked` (sources above the line, export and charge below), `grouped` (home supply next to solar production), `consumption` or `production` (one plain bar) |
| `unit` | `auto` | `auto` picks Wh, kWh or MWh by size; or `Wh`, `kWh`, `MWh` |
| `chart_height` | 180 (230 when wide) | Height of the chart in px |
| `zoom` | `true` | A tap or click on a bar zooms into it |
| `show_rings` | `true` | The two rings |
| `show_totals` | `true` | The totals tiles |
| `show_legend` | `true` | The legend, whose entries hide and show a series |
| `compare` | `true` | The comparison chip |
| `delta_metric` | `consumption` | What the chip compares: `consumption`, `solar`, `import`, `export` |
| `price_entity` | none | Entity holding the price of one kWh from the grid |
| `price` | none | Fixed price per kWh from the grid |
| `export_price_entity` | none | Entity holding what the grid pays per kWh |
| `export_price` | none | Fixed export price per kWh |
| `show_cost` | `true` | The cost tile (needs a price here or in the Energy dashboard; the currency is `hass.config.currency`) |
| `co2_entity` | none | Sensor with grams of CO2 per kWh of grid electricity |
| `co2_factor` | none | Grams of CO2 per kWh, used without an entity |
| `show_co2` | `true` | The CO2 tile (needs an entity or a factor) |

#### Elements of doshy-energy-bars

Style any of them under `elements:` or with `rules:`. Groups say which editor sections an element has.

| Element | Groups | What it is |
| --- | --- | --- |
| `title` | text, icon, visibility | The heading |
| `period` | text, anim, visibility | The Day/Week/Month/Year switch and the previous/next row |
| `axis_x` | text, visibility | Horizontal axis labels |
| `axis_y` | text, visibility | Vertical axis labels and the unit |
| `grid` | line, visibility | Grid lines (`color`, `width`, `dash`, `glow`) |
| `bar_consumption` | area, line, anim, visibility | The plain consumption bar |
| `bar_solar` | area, line, anim, visibility | Solar segments |
| `bar_import` | area, line, anim, visibility | Grid import segments |
| `bar_export` | area, line, anim, visibility | Grid export segments |
| `bar_battery` | area, line, anim, visibility | Battery discharge and charge segments |
| `ring_self_sufficiency` | line, text, anim, visibility | The first ring: `color` is the ring, `width` its thickness, `dash` a dashed ring, `font_*` the number, `text` the label |
| `ring_self_consumption` | line, text, anim, visibility | The second ring |
| `total` | text, box, visibility | The totals tiles |
| `cost` | text, box, visibility | The cost tile |
| `co2` | text, box, visibility | The CO2 tile |
| `delta` | text, box, anim, visibility | The comparison chip |
| `legend` | text, visibility | The legend row |
| `tooltip` | text, box | The tooltip |
| `card` | box, text, anim, visibility | The card surface itself |

For the bar elements `color` is the fill, `fill` its opacity, `gradient` and `gradient_to` fade it, `width` caps the bar thickness in px, `dash` draws a dashed outline, `glow` a glow, `animation` any of the standard element animations. Setting `visible: false` on a bar element removes that series from the chart and from the stacks.

#### Examples of doshy-energy-bars

Minimal, from the Energy dashboard:

```yaml
type: custom:doshy-energy-bars
```

Your own sensors, a month, with price and CO2:

```yaml
type: custom:doshy-energy-bars
name: House energy
period: month
periods: [day, week, month, year]
source: manual
solar_entities: [sensor.pv_energy]
grid_import_entities: [sensor.meter_import]
grid_export_entities: [sensor.meter_export]
battery_out_entities: [sensor.battery_discharge_energy]
battery_in_entities: [sensor.battery_charge_energy]
price_entity: sensor.electricity_price
export_price: 0.08
co2_entity: sensor.grid_co2_intensity
look:
  preset: aurora
```

Fine tuned, with a rule that turns the cost red while the house draws a lot:

```yaml
type: custom:doshy-energy-bars
period: week
mode: grouped
price: 0.3
elements:
  bar_solar: { color: '#ffd23f', width: 22, glow: 30 }
  bar_import: { color: '#ff6b6b', gradient: true, gradient_to: '#ffb3b3' }
  grid: { color: accent, opacity: 0.25, dash: '2 4' }
  ring_self_sufficiency: { color: '#ffd23f', width: 12 }
  tooltip: { background: '#111', color: '#ffd23f' }
rules:
  - entity: sensor.house_power
    operator: '>'
    value: 3000
    element: cost
    style: { color: '#ff5555', animation: pulse }
```

### doshy-energy-sankey

A Sankey diagram: grid, solar and battery on the left, the home in the middle, devices, "Other", what goes to the grid and what charges the battery on the right. Band thickness is proportional to the energy of the period (or the power right now in live mode). The layout is computed in the card: nodes are ordered to cut crossings, every band has a minimum thickness, bands leaving a node are stacked by where they go, and the bands are cubic ribbons. Devices below `min_share` of the home use and the ones beyond `max_devices` join "Other", together with the use nobody measured; devices that add up to more than the home are scaled to fit it. Moving over a node or band (or touching it, or focusing it with the keyboard) highlights its flows, dims the rest and shows a tooltip with every flow of the node. At the full tier the bands draw in from the left.

`type: custom:doshy-energy-sankey`

#### Options of doshy-energy-sankey

| Key | Default | What it does |
| --- | --- | --- |
| `name` | Energy flow | The title. Templates work |
| `icon` | `mdi:chart-sankey-variant` | The icon in front of the title |
| `mode` | `period` | `period` (energy over a period) or `live` (power now, in watts) |
| `period` | `day` | The period shown first (period mode) |
| `periods` | all four | Periods in the switcher (period mode) |
| `first_weekday` | `monday` | Week start (period mode) |
| `source` | `auto` | `auto`, `energy_dashboard`, `manual`. In live mode the Energy dashboard supplies power sensors (`stat_rate`, `power_config`) |
| `solar_entities`, `grid_import_entities`, `grid_export_entities`, `battery_out_entities`, `battery_in_entities`, `device_entities` | none | The energy statistics of each group, as for the bars card |
| `live_solar` | none | Live solar power, positive while producing (live mode) |
| `live_grid` | none | Live grid power, positive while importing, negative while exporting |
| `live_grid_invert` | `false` | The grid sensor has the opposite sign |
| `live_battery` | none | Live battery power, positive while discharging, negative while charging |
| `live_battery_invert` | `false` | The battery sensor has the opposite sign |
| `live_devices` | none | Live device power: entity ids or rows `{ entity, name }` |
| `max_devices` | 6 | Most devices drawn; the rest join Other |
| `min_share` | 2 | Percent of the home use below which a device joins Other |
| `hide` | none | Kinds not drawn: `solar`, `grid`, `battery`, `export`, `batteryIn`, `device`, `other` |
| `names` | none | Node names, for example `{ solar: PV, grid: Mains, home: House, export: Feed-in, batteryIn: Charge, other: Rest }` |
| `unit` | `auto` | Energy unit in period mode |
| `show_percent` | `true` | Percentages next to the values (dropped on a node when it does not fit) |
| `show_legend` | `true` | The summary line under the diagram |
| `chart_height` | 330 (360 when wide) | Height of the diagram in px |

#### Elements of doshy-energy-sankey

A node or band takes the style of `node` or `band` first, then of its own element on top of it, so `node: { radius: 6 }` applies to all nodes and `node_solar: { color: gold }` only to solar.

| Element | Groups | What it is |
| --- | --- | --- |
| `title` | text, icon, visibility | The heading |
| `period` | text, anim, visibility | The switch and the previous/next row |
| `node` | area, anim, visibility | All nodes (`radius` also works in YAML) |
| `node_solar`, `node_grid`, `node_battery`, `node_home`, `node_export`, `node_battery_in`, `node_device`, `node_other` | area, anim, visibility | One kind of node. `visible: false` leaves the node and its flows out and lays the rest out again |
| `band` | area, anim, visibility | All bands |
| `band_solar`, `band_grid`, `band_battery`, `band_device` | area, anim, visibility | Bands from solar, from the grid, from the battery, to devices and Other. Without a `color` a band fades from the colour of its source node to the colour of its target node |
| `label` | text, visibility | Node names |
| `value` | text, visibility | Node values and percentages |
| `legend` | text, visibility | The summary line |
| `tooltip` | text, box | The tooltip |
| `card` | box, text, anim, visibility | The card surface itself |

#### Examples of doshy-energy-sankey

Minimal:

```yaml
type: custom:doshy-energy-sankey
```

Live, from your power sensors:

```yaml
type: custom:doshy-energy-sankey
mode: live
source: manual
live_solar: sensor.pv_power
live_grid: sensor.grid_power
live_battery: sensor.battery_power
live_devices:
  - sensor.heat_pump_power
  - entity: sensor.ev_charger_power
    name: Car
```

Fine tuned, a week, three devices, own colours:

```yaml
type: custom:doshy-energy-sankey
period: week
max_devices: 3
names: { grid: Mains, solar: PV }
elements:
  node_solar: { color: '#ffd23f', glow: 40 }
  band_solar: { color: '#ffd23f', fill: 0.6 }
  band: { fill: 0.35 }
  label: { font_size: 12, font_weight: 700 }
  value: { color: accent2 }
rules:
  - entity: sensor.grid_power
    operator: '>'
    value: 2000
    element: node_grid
    style: { color: '#ff3b30', animation: pulse }
```

## Notes and limits

- The time zone is the browser's. Home Assistant groups day, week and month statistics in the time zone of the server; a row is placed by the middle of its span so an offset of up to 12 hours still lands in the right local day, but a viewer far from the server time zone may see a bar shifted at the edges.
- Statistics are cached for five minutes and the running period is refreshed on that cadence; the card itself has no timer faster than that. Live mode repaints when a sensor changes.
- Going back a period asks Home Assistant again (one `recorder/statistics_during_period` request for the period and one for the previous period of the comparison); visiting a period again within five minutes is served from the cache.
- The allocation of flows is made per bucket (hours for a day, days for a week or month, months for a year): a year is the sum of its months, so for the year the split between "solar to home" and "solar to grid" is a monthly one.
- Cost uses one price for the whole period (the price now, or the fixed or dashboard price), not a time of use tariff history.
- A device meter that is nested inside another meter must be marked as included in the Energy dashboard (or left out of the list); otherwise it is counted twice (the Sankey scales devices down to the home use as a safety net).
- With no export statistic the export is 0; with no solar the self-consumption ring is not drawn; with no data in the period the card says so instead of drawing empty axes.
- Needs the recorder with long-term statistics, and a connection (`hass.callWS`); without a connection the card shows a short message and tries again.
- The comparison counts only the buckets that have ended: for today at 17:25 it compares the hours up to 17:00 with the same hours of the previous day. Early in a period (the first bucket still running) there is nothing to compare and the chip is not drawn.
