# Energy cards: doshy-energy-flow and doshy-power-now

Two native Home Assistant cards for the live power of a home. Both follow the Doshy card model (see `docs/lovelace-cards.md`): every part is an **element** you can style (`elements:`), restyle by state (`rules:`) and hide, the Look system (presets, palette, card styles) applies, the visual editor reads the same description, and animation is gated by the performance tier: **Eco and `prefers-reduced-motion` draw everything still** (no particles, no count-up, no pulse).

More energy cards (statistics, history, costs) live on `docs/lovelace-cards-energy-stats.md`.

Sign conventions used by both cards, everywhere:

| Node | Positive means | Negative means |
| --- | --- | --- |
| Solar | producing | (treated as zero) |
| Grid | importing | exporting |
| Battery | discharging | charging |
| Home, EV, heat pump, water heater, devices | consuming | (treated as zero) |

If a sensor reports the opposite sign, set its `invert: true`. Sensors may report `W`, `kW`, `MW` or `mW`; a sensor with no unit counts as watts. An energy sensor (`kWh`) is not power and is ignored.

---

### doshy-energy-flow

An animated flow diagram of a home: solar, grid, battery, home, an EV, a heat pump, a water heater and up to 8 more devices. Lines join the nodes, **particles travel the lines** (speed, size and number follow the power, direction follows the sign), lines get thicker with power, and chips show self-sufficiency, self-consumption and the balance of the moment.

```yaml
type: custom:doshy-energy-flow
```

With no more than that the editor stub uses `source: energy_dashboard`: the card reads the Energy dashboard preferences (`energy/get_prefs`) and draws what is set up there.

#### Where the numbers come from

* `source: entities` (default): only the sensors named in the card.
* `source: energy_dashboard`: nodes you did not set up are filled from the Energy dashboard: solar, grid, battery (with its level sensor and capacity) and its individual devices. For each, power comes from the first thing that reads: the `stat_rate` power sensor of the preference (the newer `power_config` forms are understood too, including inverted sensors and separate in/out sensors), else the **latest complete 5 minute long term statistic** of the energy sensor turned into watts (asked from the recorder, at most once a minute). Sensors set in the card always win over the dashboard for that node. If the preferences cannot be read the card says so and falls back to the sensors in the card.
* Missing pieces are worked out: solar + grid + battery = home. One unreadable node is solved from the others (shown with a note in its tooltip). A node that has a sensor but no reading shows `n/a` and counts as zero. A grid is derived and shown when solar and home are known but no grid sensor is set.

#### The power balance

Flows are allocated like this: solar fills the home first, then charges the battery, the rest is exported. The battery gives to the home before the grid. The grid fills the home before it charges the battery. The home is the total of the house: with `consumers_in_home: true` (default, Home Assistant's way) the home sensor already includes the EV, heat pump and devices; with `false` the home sensor is the rest of the house and the total is home plus the devices.

#### Layouts (`layout`)

| Layout | What it is |
| --- | --- |
| `diagram` | Solar on top, grid, home and battery in a row, consumers below (wrapping into rows, with a bus line when there are many), curved lines with particles. Like the Home Assistant energy card. |
| `sankey_live` | Sources on the left, where they go in the middle (home, battery, grid export), what the home spends on the right. Bands as thick as the power with a moving texture. |
| `orbit` | The home in the middle, sources on the upper half of a ring, consumers on the lower half. Dots circle the ring in the colours of where the energy comes from. |
| `compact` | A row of chips: sources, an arrow, the home, an arrow, the consumers. Small triangles show whether a source gives or takes. |

#### Options

| Key | Default | What it does |
| --- | --- | --- |
| `name` | none | Title. No title row when both `name` and `icon` are empty. |
| `icon` | none | Icon of the title row. |
| `layout` | `diagram` | `diagram`, `sankey_live`, `orbit` or `compact`. |
| `source` | `entities` | `entities` or `energy_dashboard` (see above). |
| `solar.entity` | none | Solar power sensor. |
| `solar.invert` | `false` | The sensor reports the opposite sign. |
| `grid.entity` | none | Grid power sensor (positive = importing). With `grid.export_entity` it is the import power only. |
| `grid.export_entity` | none | A second, non negative sensor for export. |
| `grid.invert` | `false` | The sensor(s) report the opposite sign. |
| `battery.entity` | none | Battery power sensor (positive = discharging). With `battery.charge_entity` it is the discharge power only. |
| `battery.charge_entity` | none | A second, non negative sensor for charging. |
| `battery.invert` | `false` | Opposite sign. |
| `battery.soc_entity` | none | Battery level in percent: a ring round the node, the icon follows it. |
| `battery.capacity_kwh` | none | Usable capacity: the tooltip says how long until full or empty. |
| `home.entity` | none | Total consumption. Empty: worked out from solar, grid and battery. |
| `home.invert` | `false` | Opposite sign. |
| `consumers_in_home` | `true` | The home sensor already includes EV, heat pump and devices. |
| `ev.entity` | none | EV charger power. |
| `ev.soc_entity` | none | EV battery level: a ring round the EV. |
| `ev.invert` | `false` | Opposite sign. |
| `heat_pump.entity` / `heat_pump.invert` | none / `false` | Heat pump power. |
| `water_heater.entity` / `water_heater.invert` | none / `false` | Water heater power. |
| `devices` | none | Up to 8 more consumers: rows of `entity` (required), `name`, `icon`, `color`, `invert`. |
| `energy_devices` | `true` | With `source: energy_dashboard` and no `devices` set: show the dashboard's devices (those already counted inside another device are skipped). |
| `energy_devices_max` | `4` | How many dashboard devices (0 to 8). |
| `unit` | `auto` | `auto` (W below 1000, kW above), `W` or `kW`. |
| `decimals` | auto | Decimals of the numbers (0 to 4). Empty: 0 for watts, 1 or 2 for kilowatts. |
| `idle_threshold` | `10` | Readings under this many watts count as zero and carry no particles. |
| `max_power` | auto | The power (W) that gets the thickest lines and fastest particles. Empty: the biggest reading plus headroom, never under 3 kW. |
| `hide_idle` | `false` | Consumers at zero are not drawn. |
| `show_stats` | `true` | Show the figure chips. |
| `stats` | `[self_sufficiency, balance]` | Any of `self_sufficiency` (share of the home use from solar and battery, also a ring round the home), `self_consumption` (share of the solar energy used at home or stored), `balance` (importing, exporting or balanced, with the power). |
| `show_legend` | `false` | Colour legend of solar, grid, battery and home. |
| `show_edge_values` | `auto` | Power written on the lines: `auto` (only when nothing animates), `always`, `never`. |
| `particles` | `true` | Off: static arrows only, as in Eco. |
| `particle_density` | `1` | Number of dots per line (0.25 to 3). |
| `particle_size` | `1` | Dot size factor (0.5 to 2.5). |
| `speed` | `1` | Dot speed factor (0.25 to 3). |
| `max_particles` | `60` | The most dots on screen for the whole card (0 to 120). |
| `curve` | `0.5` | How much the lines bend (0 straight, 1 very curved). |

Plus the card options every Doshy card has: `look`, `theme`, `performance` (`auto`, `eco`, `full`), `templating`, `height` (the diagram stretches its rows up to 40 percent to fill it), `rules`, `visibility`, `tap_action`, `hold_action`, `double_tap_action`.

#### Elements

| Element | Groups | What it styles |
| --- | --- | --- |
| `title` | text, icon, visibility | The title row. |
| `node` | box, anim | The disc of every node (background, border, shadow, glow, radius). |
| `node_icon` | icon, anim | The icon of every node (size, colour, picture, animation). |
| `node_value` | text | The number of every node. `text` can be a template. |
| `node_label` | text | The name under every node. |
| `edge` | line, visibility | Every flow line: `color` (default: the colour of the source node), `width` (default: from the power), `dash`, `glow`. |
| `particle` | line, visibility | The dots: `color`, `width` (diameter in px), `glow`, `opacity`. |
| `soc_ring` | line, visibility | The level ring of the battery and EV (and the self-sufficiency ring of the home). |
| `home`, `solar`, `grid`, `battery`, `ev`, `heat_pump`, `water_heater`, `device` | box, icon, text, anim, visibility, actions | One kind of node. `color` is the colour of the node and of the flows that leave it (defaults: home accent, solar amber, battery green, EV cyan, heat pump orange, water heater red, devices accent 2; the grid is blue while importing and purple while exporting). `text` is the name. `icon` the glyph. Tap opens more-info of the node's sensor. |
| `chip` | text, box, anim, visibility | The figure chips. |
| `legend` | text, visibility | The legend. |

Rules see the entity they name: `entity: sensor.grid_power, operator: <, value: 0, element: grid, style: { color: '#ff5d8f' }` recolours the grid while it exports.

#### Examples

Minimal, from your own sensors:

```yaml
type: custom:doshy-energy-flow
name: Energy now
solar: { entity: sensor.solar_power }
grid: { entity: sensor.grid_power }
battery: { entity: sensor.battery_power, soc_entity: sensor.battery_level }
home: { entity: sensor.house_power }
```

From the Energy dashboard, orbit layout, six devices at most:

```yaml
type: custom:doshy-energy-flow
source: energy_dashboard
layout: orbit
energy_devices_max: 6
unit: kW
decimals: 1
```

Fine tuned, with a rule and a sign fix:

```yaml
type: custom:doshy-energy-flow
layout: diagram
grid: { entity: sensor.grid_power, invert: true }   # this meter is positive while exporting
solar: { entity: sensor.solar_power }
home: { entity: sensor.house_power }
ev: { entity: sensor.wallbox_power, soc_entity: sensor.car_battery }
devices:
  - { entity: sensor.oven_power, name: Oven, icon: mdi:stove }
stats: [self_sufficiency, self_consumption, balance]
show_legend: true
particle_density: 1.6
speed: 1.3
max_power: 8000
elements:
  solar: { color: '#ffd23f', glow: 60, text: Roof }
  edge: { glow: 40 }
  particle: { width: 5 }
  soc_ring: { width: 6 }
rules:
  - { entity: sensor.grid_power, operator: '>', value: 0, element: grid, style: { color: '#ff5d8f', animation: breathe } }
```

#### Notes and limits

* Particles are CSS `offset-path` dots, only at the full tier, at most `max_particles` on the whole card and 10 per line, with speed and count snapped to a few steps so a wobbling reading does not restart animations. Under Eco there are no particles: static arrows sit on the lines and the power is written on them.
* The diagram uses the card width (not the height); `height` only stretches it. With more than 5 consumers the discs shrink and wrap into rows joined by a bus line; in the orbit layout a very large number of consumers shows only icons (the tooltip has the rest). In the Sankey layout labels of bars too close to each other are left out (the tooltip stays).
* The orbit and compact layouts show the **net** flow of each node through the home (a solar array that charges the battery and exports shows as solar to home, home to battery, home to grid). The diagram and Sankey layouts show the real paths.
* Power from long term statistics lags by a few minutes and is only as exact as the 5 minute average.
* What only a real Home Assistant shows: the Material Design icons (the test page draws a letter), the real `energy/get_prefs` answers of your installation, the real recorder statistics.

---

### doshy-power-now

The live power of one sensor: a big number that counts up with automatic W or kW, a colour that follows the level, a sparkline of the last minutes (seeded from the history, then kept live in memory), today's maximum, an optional cost per hour and small solar, grid and battery chips. Layout `ring` puts the number inside a gauge.

```yaml
type: custom:doshy-power-now
entity: sensor.house_power
```

#### Options

| Key | Default | What it does |
| --- | --- | --- |
| `entity` | none (required) | The power sensor (W or kW). |
| `name` | the entity name | Title. |
| `icon` | `mdi:flash` | Icon. |
| `layout` | `number` | `number` (big number) or `ring` (number inside a 270 degree gauge ring). |
| `invert` | `false` | The sensor reports the opposite sign. |
| `unit` | `auto` | `auto` (W below 1000, kW above), `W` or `kW`. |
| `decimals` | auto | Decimals (0 to 4). |
| `sparkline` | `area` | `area`, `line` or `none`. |
| `minutes` | `30` | The sparkline window, 5 to 240 minutes. |
| `show_max` | `true` | Today's maximum: a dashed line on the sparkline, a text line, a tick on the ring. Read from the hourly statistics of the day and from live readings. |
| `levels` | green, amber from 1500 W, red from 3500 W | Rows of `above` (W) and `color`: from this power on, this colour. |
| `smooth_colors` | `true` | Blend between levels (only for `#rgb` and `#rrggbb` colours); off: one colour per level. |
| `gauge_max` | auto | The power that fills the ring (W). Empty: a round number above today's maximum. Only for `layout: ring`. |
| `price_entity` | none | A sensor with the price per kWh: the card shows the cost per hour. |
| `price` | none | A fixed price per kWh, used when no price sensor is set or it has no number. |
| `currency` | the Home Assistant currency | Shown after the cost. |
| `solar_entity` | none | Solar power chip. |
| `grid_entity` / `grid_invert` | none / `false` | Grid power chip (positive = importing; negative shows as exporting). |
| `battery_entity` / `battery_invert` | none / `false` | Battery power chip (negative shows as charging). |

Plus the card options every Doshy card has (`look`, `theme`, `performance`, `templating`, `height`, `rules`, `visibility`, actions). Tap opens more-info of the sensor by default.

#### Elements

| Element | Groups | What it styles |
| --- | --- | --- |
| `title` | text, visibility | The title. |
| `icon` | icon, anim, visibility, actions | The icon. |
| `value` | text, anim, actions | The big number (`font_size` sets its size; the colour follows the level unless you set `color`). |
| `unit` | text | `W` or `kW`. |
| `sparkline` | line, visibility | The line (`color`, `width`, `glow`). |
| `sparkline_area` | area, visibility | The fill under the line (`fill`, `gradient`, `gradient_to`, `color`). |
| `max_marker` | text, line, visibility | The dashed maximum line and its label (`text` is a template). |
| `cost` | text, visibility | The cost per hour (`text` is a template). |
| `ring`, `ring_track` | line, (anim), visibility | The level arc and its track of the ring layout. |
| `chip` | text, box, icon, anim, visibility, actions | The solar, grid and battery chips. |

#### Examples

```yaml
type: custom:doshy-power-now
entity: sensor.house_power
name: House
price_entity: sensor.electricity_price
solar_entity: sensor.solar_power
grid_entity: sensor.grid_power
battery_entity: sensor.battery_power
```

```yaml
type: custom:doshy-power-now
entity: sensor.house_power
layout: ring
minutes: 60
sparkline: line
gauge_max: 9000
levels:
  - { above: 0, color: '#22d3ee' }
  - { above: 3000, color: '#a78bfa' }
  - { above: 8000, color: '#ff5d8f' }
elements:
  value: { font_size: 44, font_weight: 800 }
  sparkline: { width: 3, glow: 40 }
```

A rule on the number:

```yaml
type: custom:doshy-power-now
entity: sensor.house_power
rules:
  - { operator: '>', value: 8000, element: value, style: { animation: pulse } }
```

#### Notes and limits

* The sparkline history lives in memory: it is seeded from Home Assistant's history when the card appears and gets one point per reported change. Reloading the page seeds it again. It slides on a timer of 30 seconds, never faster.
* The count-up animates from the previous number; when the unit switches between W and kW the number counts up from zero (Eco shows the new number at once).
* A sensor in an energy unit, unavailable or missing gives a one line note instead of the card.
* Today's maximum comes from hourly statistics, so a sensor without long term statistics falls back to the readings the card has seen.
