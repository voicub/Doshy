# Doshy misc cards: quick actions, alerts, clock, hero, sensors, floor plan

Six native Lovelace cards. They share the model of every Doshy card (see `docs/lovelace-cards.md`): the Look, the `elements` / `rules` / `visibility` / actions model, Eco and full performance tiers, the visual editor built from each card's spec.

Everything here animates only at the full performance tier (`performance: full`, or `auto` on a device that does not ask for reduced motion). Eco and reduced motion draw the same cards still: no glow breathing, no flip, no marquee, no rotation, no sparkline reveal.

Options every card has (not repeated below): `look`, `theme`, `performance`, `height`, `templating`, `elements`, `rules`, `visibility`, `tap_action`, `hold_action`, `double_tap_action`. The cards with a heading also have `name` and `icon` (quick, ticker, sensors, floor plan). The clock and the hero draw their own header and have none.

List options (`items`, `alerts`, `notes`, `entities`, `zones`, `toggles`) are lists of rows. Where a row needs an entity, a plain entity id is accepted as a row when the list has an `entity` field.

None of these cards need Doshy's server. They read `hass` and talk to Home Assistant only.

## Timers at a glance

| Card | What ticks | When |
| --- | --- | --- |
| Quick | nothing | Repaints only when one of the listed entities changes. |
| Ticker | one minute tick (ages, open durations) and, in rotate mode, one timer for the next item | Only while the card is on screen. The rotation timer exists only at the full tier. No marquee or rotation under Eco. |
| Clock | one timeout aligned to the next second (`show_seconds: true`) or minute | Re-armed by each paint, so a card that is off screen stops ticking and starts again when seen. |
| Hero | one minute tick (greeting and sky) and a repaint when a count (people, lights, doors), the alarm or the temperature changes | Not on every state change of the house. |
| Sensors | nothing, plus one history request for all sparklines and trends | At most every 5 minutes. |
| Floor plan | nothing | Pan and zoom run on pointer events. |

### doshy-quick

A grid, rail or row of pills of big action buttons. Each row is an entity (it glows when on, in the light's own colour for lights) or just an action (a scene, a script, any service). Each row has its own colour, text, tap, hold and double tap, and can ask before it runs.

`type: custom:doshy-quick`

| Option | Default | What it does |
| --- | --- | --- |
| `items` | none | The buttons, a list of rows (below). A row with neither an entity nor an action is ignored. |
| `layout` | `grid` | `grid` (tiles in columns), `rail` (one row that scrolls sideways and snaps), `pills` (small buttons that wrap). |
| `columns` | 3 | Tiles per row, 1 to 6 (`grid` layout). |
| `show_name` | true | The name. |
| `show_state` | true | The text under the name: the row's `state` text, else the entity state. Scenes and buttons show none (their state is a time stamp). |
| `active_color` | `state` | The colour of a tile that is on. `state` is the light colour, else the card accent. Any CSS colour. A row can set its own. |
| `haptic` | true | A short buzz on tap on touch devices that have one. |
| `confirm` | false | Ask before every tap. A row can override this with its own `confirm`. |

Row options: `entity`, `name`, `icon`, `color` (colour when on), `state` (text under the name, a template such as `{{ attr.brightness_pct }}%`), `confirm`, `tap_action`, `hold_action`, `double_tap_action`. An entity row toggles on tap (details instead for sensors and other things that cannot toggle) and opens the details on hold. A row without an entity has no default action: give it `tap_action`.

Toggle state is shown by the glow: a tinted surface, a lit border, a soft shadow and a glowing icon disc that breathes slowly at the full tier. Scenes, buttons and events never glow.

Elements (`elements.<id>`):

| Element | Groups | What it is |
| --- | --- | --- |
| `title` | text, visibility | The heading (when `name` is set). |
| `tile` | box, anim, visibility | The button surface. |
| `icon` | icon, anim, visibility | The icon. |
| `icon_bg` | box, anim | The disc behind the icon, and its glow (`glow` here is the glow strength). |
| `name` | text, visibility | The name. |
| `state` | text, visibility | The line under the name. |

Rules take an `entity` (default: the row's entity) and an element, so `rules` can restyle one tile by its state.

Minimal:

```yaml
type: custom:doshy-quick
name: Quick actions
items:
  - entity: light.living_room
  - entity: switch.coffee
  - entity: scene.movie
  - entity: script.goodnight
```

Fine tuned:

```yaml
type: custom:doshy-quick
layout: grid
columns: 4
haptic: true
items:
  - entity: light.living_room
    color: '#ff9d3d'
  - entity: lock.front
    confirm: true
    hold_action: { action: more-info }
  - name: All off
    icon: mdi:lightbulb-off
    tap_action:
      action: perform-action
      perform_action: light.turn_off
      target: { entity_id: all }
  - entity: light.hall
    double_tap_action: { action: perform-action, perform_action: light.turn_off, target: { entity_id: light.hall } }
elements:
  tile: { radius: 22 }
  icon_bg: { glow: 40 }
```

Rules:

```yaml
type: custom:doshy-quick
layout: pills
items: [light.kitchen, light.bedroom]
rules:
  - entity: light.kitchen
    operator: '='
    value: 'on'
    element: tile
    style: { border: 2, border_color: '#7cf', animation: breathe }
```

Notes: a double tap action makes a single tap wait 260 ms to be sure it is not the first of two. Confirmation uses the browser's confirm dialog.

### doshy-ticker

An alerts and anomaly feed. Items come from four sources and are shown newest first (or most severe first), in a list or as one auto rotating line, with a count badge and an all clear state.

`type: custom:doshy-ticker`

| Option | Default | What it does |
| --- | --- | --- |
| `mode` | `list` | `list`: one line per item. `rotate`: one line that fades to the next item every few seconds (long messages scroll sideways first). |
| `sort` | `newest` | `newest`: the latest first, items without a time last in the order given. `severity`: critical, warning, info, newest first within each. |
| `max_items` | 6 | Most items in the list; `+N more` for the rest. |
| `rotate_seconds` | 5 | Seconds per item in rotate mode (longer for a scrolling message). |
| `show_count` | true | The count badge, coloured by the worst severity. In rotate mode it is a button that steps to the next item (the only way to step under Eco). |
| `show_time` | true | How long ago the problem began (`now`, `5m`, `3h`, `2d`). |
| `all_clear_text` | `All clear` | What shows when there is nothing to report. Templates work. |
| `alerts` | none | Alert rules (below). |
| `notifications` | true | Home Assistant's persistent notifications (the bell in the sidebar). |
| `notification_severity` | `info` | Severity given to notifications. |
| `entities` | none | Entities checked for the automatic problems below. |
| `check_unavailable` | true | Report entities in `entities` whose state is `unavailable` (warning). An entity that does not exist is skipped. |
| `check_battery` | true | Report low batteries among `entities`: the `battery_level` attribute, or a battery sensor in %. |
| `battery_below` | 20 | The limit in %. Critical under half of it, else warning. |
| `check_open` | true | Report doors, windows and garage doors among `entities` (binary sensors of those device classes, covers of door, window, garage or gate class) that have been open longer than `open_minutes`. |
| `open_minutes` | 10 | Minutes. Critical at six times that. |
| `notes` | none | Fixed items (below). |
| `text_unavailable` | `{name} is unavailable` | Message of the unavailable problem. Placeholder: `{name}`. |
| `text_battery` | `Low battery: {name} ({value}%)` | Placeholders: `{name}`, `{value}`. |
| `text_open` | `{name} has been open for {time}` | Placeholders: `{name}`, `{time}`. |

Alert row options: `entity` (required), `attribute` (empty: the state), `operator` (`=`, `!=`, `<`, `>`, `<=`, `>=`, `in`, `between`, `contains`; default `=`), `value`, `value2` (upper end of `between`), `message` (a template, default `{{ name }}: {{ state }}`), `severity` (`critical`, `warning` default, `info`), `icon`. The item shows while the test holds; its time is when the entity last changed.

Note row options: `text` (a template), `severity` (default `info`), `icon`, `entity` (opened on tap).

Notifications are read with a subscription (`persistent_notification/subscribe` through `hass.connection.subscribeMessage`) that lives while the card is shown and is released when it leaves the page. The dismiss button on a notification item calls the Home Assistant service `persistent_notification.dismiss` with its `notification_id`. If your Home Assistant is too old to subscribe, the card logs one warning and shows the other sources.

Tapping an item opens its entity (`more-info`); notes and notifications without an entity do nothing on tap.

Elements:

| Element | Groups | What it is |
| --- | --- | --- |
| `title` | text, icon, visibility | The heading. |
| `badge` | text, box, anim, visibility | The count badge. |
| `item` | box, anim, visibility, tap | An item surface (tap opens the entity). |
| `icon` | icon, anim, visibility | The item icon; `icon` here replaces the severity icon of all items. |
| `message` | text, visibility | The message. |
| `meta` | text, visibility | The time. |
| `dismiss` | icon, box, visibility | The dismiss button of notifications. |
| `clear` | text, icon, visibility | The all clear message; `icon` changes its icon. |
| `critical`, `warning`, `info` | icon | The colour and icon of items of that severity (defaults red, amber, blue). |

Minimal:

```yaml
type: custom:doshy-ticker
name: Alerts
entities:
  - binary_sensor.front_door
  - sensor.door_sensor_battery
  - sensor.living_temperature
```

Fine tuned (rotating line):

```yaml
type: custom:doshy-ticker
mode: rotate
rotate_seconds: 4
sort: severity
open_minutes: 5
battery_below: 25
entities: [binary_sensor.front_door, binary_sensor.kitchen_window, person.mark]
alerts:
  - entity: sensor.co2
    operator: '>'
    value: 1000
    message: 'CO2 is {{ state }} ppm, open a window'
    severity: critical
  - entity: lock.front
    value: unlocked
    message: Front door is unlocked
    severity: warning
notes:
  - text: Bins go out tonight
    icon: mdi:trash-can
elements:
  critical: { color: '#ff2d95', icon: mdi:fire-alert }
```

Rules:

```yaml
type: custom:doshy-ticker
alerts:
  - { entity: sensor.freezer_temperature, operator: '>', value: -10, message: 'Freezer warming up', severity: critical }
rules:
  - entity: sensor.freezer_temperature
    operator: '>'
    value: -10
    element: item
    style: { animation: pulse }
```

Notes: the minute tick keeps ages and open durations current. Item order: the list is rebuilt on every paint from the current states, so an item disappears as soon as its condition clears.

### doshy-clock

A clock, date and greeting hero in three styles, with time zones, 12 or 24 hours and optional sunrise, sunset and weather chips.

`type: custom:doshy-clock`

| Option | Default | What it does |
| --- | --- | --- |
| `variant` | `digital` | `digital`, `analog` (an SVG face with ticks, numbers and hands) or `flip` (split flap digit cards that flip when a digit changes, at the full tier). |
| `time_zone` | this device | An IANA name (`Europe/Bucharest`). An unknown name is an error telling you so. |
| `format` | `auto` | `auto` follows your Home Assistant profile, `12h`, `24h`. |
| `show_seconds` | false | Seconds (a sweeping, bouncing second hand on the analog face). Ticks every second while the card is on screen; without seconds the card updates once a minute, on the minute. |
| `numerals` | true | Numbers on the analog face. |
| `show_date` | true | The date. |
| `date_format` | `dddd, D MMMM` | Tokens: `dddd` Monday, `ddd` Mon, `D` 5, `DD` 05, `M` 3, `MM` 03, `MMM` Mar, `MMMM` March, `YY` 26, `YYYY` 2026. Names follow your language. Other text is kept. |
| `show_greeting` | true | The greeting by part of the day. |
| `user_name` | signed in user | The name in the greeting; empty uses the first name of the Home Assistant user (`hass.user.name`), `-` shows no name. |
| `greeting_morning` | `Good morning` | 05:00 to 11:59. |
| `greeting_afternoon` | `Good afternoon` | 12:00 to 16:59. |
| `greeting_evening` | `Good evening` | 17:00 to 21:59. |
| `greeting_night` | `Good night` | 22:00 to 04:59. The day part follows `time_zone`. |
| `show_sun` | false | Chips with the next sunrise and sunset, read from `next_rising` and `next_setting` of the sun entity. |
| `sun_entity` | `sun.sun` | The sun entity. |
| `weather` | none | A weather entity: a chip with temperature and condition. |
| `zones` | none | More small clocks: rows of `label` and `time_zone`. |

Elements:

| Element | Groups | What it is |
| --- | --- | --- |
| `greeting` | text, visibility | The greeting; `text` replaces it (templates work, the name is not added). |
| `time` | text, anim, visibility | The digital time; `font_size` here replaces the automatic size. |
| `seconds` | text, visibility | The digital seconds. |
| `ampm` | text, visibility | AM or PM. |
| `flip` | box, text | One flip digit card; `font_size` here sets the size of the flip clock. |
| `date` | text, visibility | The date; `text` replaces it. |
| `face` | area, line | The analog face disc (`color`, `fill`, `width`). |
| `ticks` | line, visibility | The tick marks. |
| `numerals` | text, visibility | The numbers. |
| `hour_hand`, `minute_hand`, `second_hand` | line (the second hand also visibility) | The hands (`color`, `width`, `glow`). The second hand is the accent colour by default. |
| `hub` | area, line | The centre cap. |
| `chip` | box, text, icon, visibility | Sun and weather chips. |
| `zone` | box, text, visibility | The extra clocks. |

The time size is automatic: it is the largest that fits the card width. A card in a cell with a fixed height that would clip draws smaller until it fits.

Minimal:

```yaml
type: custom:doshy-clock
```

Fine tuned:

```yaml
type: custom:doshy-clock
variant: analog
show_seconds: true
time_zone: America/New_York
show_sun: true
weather: weather.home
elements:
  hour_hand: { color: accent, width: 6 }
  second_hand: { color: '#ff4d6d' }
  face: { fill: 0.12 }
```

Rules:

```yaml
type: custom:doshy-clock
variant: digital
rules:
  - entity: alarm_control_panel.home
    operator: '='
    value: triggered
    element: time
    style: { color: '#ff5a5f', animation: pulse }
```

Notes: world clocks use `zones`; the analog face and digital time use `time_zone`. Day part greetings use the hour in `time_zone`.

### doshy-hero

A greeting header: a big greeting with the person's name, a subtitle template, status chips (people home, lights on, open doors, alarm state, temperature), quick toggle chips and a background that follows the time of day.

`type: custom:doshy-hero`

| Option | Default | What it does |
| --- | --- | --- |
| `greeting` | by time of day | A template. Empty: Good morning, afternoon, evening or night (this device's time). |
| `user_name` | person or user | The name. Empty: the `person` entity name, else the first name of the Home Assistant user. `-` shows none. |
| `person` | none | A person entity: its photo (or the first letter of the name) is shown and its name is used. |
| `subtitle` | `{{ date }}` | A template. Besides the usual `{{ state }}` functions: `{{ date }}`, `{{ time }}`, `{{ greeting }}`, `{{ name }}`, `{{ people_home }}`, `{{ people_total }}`, `{{ lights_on }}`, `{{ lights_total }}`, `{{ doors_open }}`, `{{ alarm }}`, `{{ temperature }}`. With `templating: jinja` Home Assistant renders it and these extra names are not available. |
| `chips` | all five | Which status chips to show and in which order: `people`, `lights`, `doors`, `alarm`, `temperature`. A chip with nothing to count (no people, no alarm panel) is left out. |
| `people_entities` | every person | Limit the people count. |
| `light_entities` | every light | Limit the lights count (lights and switches). |
| `door_entities` | every door | Limit the doors count. Empty: every door, window and garage binary sensor and such cover. |
| `alarm_entity` | first alarm panel | The alarm chip. |
| `temperature_entity` | first temperature sensor | The temperature chip. |
| `toggles` | none | Quick toggle chips: rows of `entity`, `name`, `icon`, `color`. Tap toggles, hold opens the details. |
| `background` | `time_of_day` | `look` (only the card Look), `time_of_day` (a sky tint: warm morning, blue afternoon, dusk, a starry night) or `image`. |
| `background_image` | none | An address starting with `http://`, `https://` or `/` (for example `/local/home.jpg`), for `background: image`. |

Elements:

| Element | Groups | What it is |
| --- | --- | --- |
| `bg` | box, anim, visibility | The background layer. |
| `avatar` | box, visibility | The photo. |
| `greeting` | text, visibility | The greeting line (`text` replaces it; `font_size` replaces the automatic size of the greeting and name). |
| `name` | text, visibility | The name (accent colour by default). |
| `subtitle` | text, visibility | The subtitle (`text` replaces the option). |
| `chip` | box, text, icon, anim | Style for every chip. |
| `people`, `lights`, `doors`, `alarm`, `temperature` | box, text, icon, anim, visibility | One chip each; they win over `chip`. `text` replaces the label (templates see the same names as the subtitle). The alarm and temperature chips open their entity on tap. |
| `toggle` | box, text, icon, anim, visibility | The toggle chips. |

The alarm chip is green when armed, amber while arming or pending, red and pulsing when triggered. The doors chip is amber with an open door.

The greeting is as large as fits the card (up to 46 px) and draws smaller when a fixed height cell would clip it.

Minimal:

```yaml
type: custom:doshy-hero
```

Fine tuned:

```yaml
type: custom:doshy-hero
person: person.anna
subtitle: '{{ lights_on }} lights on, {{ doors_open }} doors open, {{ temperature }}'
chips: [people, lights, alarm]
toggles:
  - { entity: light.living_room, name: Living }
  - { entity: scene.movie, name: Movie, icon: mdi:movie-open }
elements:
  chip: { background: 'rgba(0,0,0,.25)' }
  name: { font_family: serif }
```

Rules:

```yaml
type: custom:doshy-hero
rules:
  - entity: alarm_control_panel.home
    operator: '='
    value: triggered
    element: card
    style: { background: '#5a1010' }
```

Notes: the hero reads every `light.*`, `person.*` and door entity of the house, but repaints only when a count, the alarm or the temperature changes, never on every state change.

### doshy-sensors

A stat wall: a grid of sensor tiles with big auto sized numbers, optional sparklines (one history request for all tiles), trend arrows, threshold colours, and unavailable sensors dimmed.

`type: custom:doshy-sensors`

| Option | Default | What it does |
| --- | --- | --- |
| `entities` | none | The sensors, a list of rows (below). |
| `layout` | `tiles` | `tiles` (icon, name, big value, sparkline), `list` (one row each: name, sparkline, value), `chips` (small pills with icon and value; the name is the tooltip). |
| `columns` | 0 | Fixed number of columns, 0 for as many as fit (`list` layout: 1 unless set). |
| `min_tile_width` | 132 | The narrowest tile in px when `columns` is 0. |
| `show_icon` | true | Icons. |
| `show_name` | true | Names. |
| `sparkline` | true | A sparkline from the history. One `history/history_during_period` request covers all numeric sensors (states only, cached a minute, refreshed every 5 minutes). Not in `chips`. |
| `hours` | 24 | The history window, 1 to 168 hours. |
| `trend` | true | A trend arrow: up or down when the last value is more than 5 percent of the series' own range away from the first, else flat. The tooltip shows the change. |

Row options: `entity` (required), `name`, `icon`, `color` (icon and sparkline colour), `unit` (empty: the sensor unit; power and energy scale to kW, kWh, MWh unless you set a unit or `decimals`), `decimals`, `warn_above`, `warn_below`, `alert_above`, `alert_below` (a value past a threshold colours the tile; alert beats warn), `warn_color` (default amber), `alert_color` (default red), `sparkline` (this tile only).

A sensor that is `unavailable` or `unknown` is dimmed and shows its state in words (`Unavailable`), with no sparkline. A text state (`home`) shows as words. The number is sized to the tile (the largest of 16 to 36 px that fits), so a long value never overflows; `elements.value.font_size` fixes the size.

Elements:

| Element | Groups | What it is |
| --- | --- | --- |
| `title` | text, icon, visibility | The heading. |
| `tile` | box, anim, visibility, tap | One tile (tap opens the details). |
| `icon` | icon, anim, visibility | The icon. |
| `name` | text, visibility | The name. |
| `value` | text, anim, visibility | The big number; `text` replaces it. |
| `unit` | text, visibility | The unit. |
| `spark` | line, visibility | The sparkline stroke. |
| `spark_area` | area | The fill under it (`color`; empty: the line colour). |
| `trend` | icon, visibility | The arrow. |

Minimal:

```yaml
type: custom:doshy-sensors
entities:
  - sensor.living_temperature
  - sensor.living_humidity
  - sensor.power_now
```

Fine tuned:

```yaml
type: custom:doshy-sensors
name: Home
columns: 3
hours: 12
entities:
  - entity: sensor.living_temperature
    name: Living room
    warn_above: 24
    alert_above: 28
    warn_below: 18
  - entity: sensor.co2
    warn_above: 800
    alert_above: 1200
  - entity: sensor.battery_level
    alert_below: 20
    color: '#3ecf8e'
  - entity: sensor.energy_total
    sparkline: false
```

Rules:

```yaml
type: custom:doshy-sensors
entities: [sensor.power_now, sensor.solar_power]
rules:
  - entity: sensor.power_now
    operator: '>'
    value: 3000
    element: value
    style: { color: '#ff5a5f', animation: breathe }
```

Notes: rules can style the `tile` of one sensor by giving the rule that sensor as its `entity`.

### doshy-floorplan

DECISION: implemented, because it works without Doshy's server. The plan is an object in the card config (`plan:`), drawn as SVG and HTML on top, with live state from `hass`. Nothing is fetched except the optional background picture you name.

`type: custom:doshy-floorplan`

| Option | Default | What it does |
| --- | --- | --- |
| `plan` | required | The plan object (schema below). |
| `tint` | `temperature` | `temperature`: each room is tinted from blue (cold) to red (hot) by its `temperature` sensor. `occupancy`: a room lights up in the accent colour while its `occupancy` entity is on, home or detecting. `none`. |
| `min_temp` | 16 | Temperature that gets the coldest tint. |
| `max_temp` | 28 | Temperature that gets the warmest tint. |
| `show_labels` | true | Room names. |
| `show_values` | true | The room temperature under its name and the value of sensor devices. |
| `zoom` | true | Pan by dragging, zoom with Ctrl and the wheel (or a trackpad pinch), two finger pinch on touch, and the +, minus and reset buttons in the corner. Zoom 1x to 8x; markers and names keep their size while the plan zooms. |

Plan schema (JSON or YAML):

```yaml
plan:
  width: 1000          # required, positive number, any unit
  height: 640          # required, positive number, same unit
  background: /local/floor.png   # optional: http://, https:// or a path starting with /
  rooms:               # optional list (up to 80)
    - name: Living room            # shown as the label
      id: living                   # optional, default room-N
      rect: [0, 0, 560, 400]       # x, y, width, height ... or:
      points: [[0, 0], [560, 0], [560, 400]]   # at least 3 [x, y] pairs
      temperature: sensor.living_temperature   # optional: tints and labels the room
      occupancy: binary_sensor.living_motion   # optional: lights the room up
      color: '#4aa8ff'             # optional: a fixed colour for this room
  devices:             # optional list (up to 400)
    - entity: light.living_room    # required entity id
      x: 280                       # required, 0 to width
      y: 200                       # required, 0 to height
      name: Ceiling                # optional, for the tooltip and label
      icon: mdi:ceiling-light      # optional, default: the entity's own icon
      color: '#ffcc66'             # optional glow colour
```

The card checks the plan when it is set and says in one sentence what to fix, for example `plan.rooms row 2 (Kitchen) needs rect: [x, y, width, height] or points: [[x, y], ...].`, `plan.devices row 3 (light.hall) is outside the plan: x must be 0 to 1000 and y 0 to 640.`, `plan.width and plan.height must be positive numbers (any unit, for example 1000 and 600).`

Devices by kind: lights glow in their real colour when on; door, window and garage sensors turn amber when open; temperature and other numeric sensors show their value as a pill; switches, fans and anything else glow in the accent colour when on; unavailable devices are dimmed. Tap toggles what can be toggled (details for sensors), hold opens the details, hover or touch shows a tooltip with the name and state.

Elements:

| Element | Groups | What it is |
| --- | --- | --- |
| `title` | text, visibility | The heading. |
| `background` | visibility, box | The background picture. |
| `room` | line, area, visibility | The room shapes (`color` sets both outline and fill, `fill` the fill opacity, `width` the outline). |
| `room_label` | text, visibility | Room names. |
| `device` | box, anim, visibility, tap, hold | The device marker. Tap toggles, hold opens the details. |
| `device_icon` | icon, anim | The marker icon. |
| `device_value` | text, visibility | The value pill of sensors. |
| `controls` | box, visibility | The zoom buttons. |

Minimal:

```yaml
type: custom:doshy-floorplan
plan:
  width: 800
  height: 500
  rooms:
    - { name: Living, rect: [0, 0, 500, 500] }
    - { name: Bedroom, rect: [500, 0, 300, 500] }
  devices:
    - { entity: light.living_room, x: 250, y: 250 }
```

Fine tuned:

```yaml
type: custom:doshy-floorplan
name: Ground floor
tint: temperature
min_temp: 17
max_temp: 25
plan:
  width: 1000
  height: 640
  background: /local/ground-floor.png
  rooms:
    - { name: Kitchen, rect: [560, 0, 440, 300], temperature: sensor.kitchen_temperature }
    - { name: Living room, points: [[0, 0], [560, 0], [560, 400], [0, 400]], temperature: sensor.living_temperature }
  devices:
    - { entity: light.kitchen, x: 780, y: 150 }
    - { entity: binary_sensor.front_door, x: 40, y: 520 }
    - { entity: sensor.living_temperature, x: 420, y: 310 }
elements:
  room: { fill: 0.4 }
  device_icon: { size: 22 }
```

Rules:

```yaml
type: custom:doshy-floorplan
plan: { width: 800, height: 500, rooms: [{ name: Garage, rect: [0, 0, 800, 500], occupancy: binary_sensor.garage_motion }], devices: [] }
tint: occupancy
rules:
  - entity: alarm_control_panel.home
    operator: '='
    value: triggered
    element: room
    style: { color: '#ff5a5f' }
```

Notes: coordinates are plain numbers in the plan's own unit; a drawing program export (SVG viewBox size) works well. The plan does not rotate. Room polygons do not have to be convex.

## Limits

Only a real Home Assistant can confirm: the real `ha-icon` and `ha-state-icon` drawing (the test page uses stand-in glyphs), the real `persistent_notification/subscribe` payloads and `persistent_notification.dismiss`, `hass.user.name` and `hass.locale.time_format` values, the visual editor's list rows, and the pinch gesture on a phone.

Texts of the automatic ticker messages and chip labels (`home`, `on`, `open`, `All off`, `Armed home`) are English; replace them with `text_*` options, `text` element settings or a template.
