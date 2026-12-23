# Doshy home cards: lights, climate, room, scenes

Four native Lovelace cards for the rooms of a house. They share the model of every Doshy card (see `docs/lovelace-cards.md`): the Look, the `elements` / `rules` / `visibility` / actions model, Eco and full performance tiers, and the visual editor built from each card's description. This page lists what is specific to these four.

Everything here is animated only at the full performance tier (`performance: full`, or `auto` on a device that does not ask for reduced motion). Eco and reduced motion draw the same cards still: no pulse, no aura breathing, no ping.

Options every card has (not repeated below): `name`, `icon` (the heading), `look`, `theme`, `performance`, `height`, `templating`, `elements`, `rules`, `visibility`, `tap_action`, `hold_action`, `double_tap_action`. A card level action applies to every element that has no action of its own, so use the element actions below (`elements.<id>.tap_action`) when you want to change one part only.

Per row options (`entities` of lights, scenes and extra tiles) can be an entity id as a plain string or an object. The first row for an entity wins when it is listed twice.

## Gestures at a glance

| Card | Tap | Drag | Hold | Keyboard |
| --- | --- | --- | --- | --- |
| Lights, orb | switches the light | up and down on orbs, left and right on list rows and grid tiles: brightness, a `light.turn_on` with `brightness_pct` at most every 180 ms and a last one on release | opens the details (more-info) | Enter or Space switches, arrow keys change the brightness by 5 |
| Lights, room switch chip | all lights off when any is on, else all on | | | Enter or Space |
| Climate, dial | | drag the handle (or press anywhere on the ring and drag): `climate.set_temperature` at most every 350 ms and a last one on release | | arrow keys step |
| Climate, plus and minus | one step | | hold repeats, slow then faster | Enter or Space |
| Room | orb switches the light, tile switches or opens the details, scene runs, chips open the details | | opens the details of an orb or tile | Enter or Space |
| Scenes | runs it, with a short buzz | | opens the details | Enter or Space |

### doshy-lights

Glowing orbs in the real colour of each light (`color` of the light: RGB, hue and saturation, colour temperature, else warm white). The glow follows the brightness, the ring around an orb shows it. Four layouts, a room switch chip, a count, sorting, a colour and temperature picker.

`type: custom:doshy-lights`

| Option | Default | What it does |
| --- | --- | --- |
| `entities` | none | The lights: a list of rows. A row is an entity id or `{ entity, name, icon, color, tap_action, hold_action }`. Lights, switches and input_boolean work (no brightness for the last two). |
| `area` | none | An area id or name (`living_room`, `Living Room`): every light of the area is added after `entities`. Found through Home Assistant's registries (entity area, else the area of its device). |
| `layout` | `orbs` | `orbs` (big glowing spheres), `list` (rows that fill with the colour up to the brightness), `chips` (compact pills), `grid` (tiles that fill like the rows). |
| `sort` | `none` | `none` as listed, `on_first` lit ones first, `name`, `brightness` brightest first (off last). Stable: equal lights keep their order. |
| `orb_size` | 64 | Orb diameter in px, 36 to 120 (`orbs` layout). |
| `columns` | 2 | Tiles per row, 1 to 6 (`grid` layout). |
| `drag_to_dim` | true | Dim by dragging. Off where the page must scroll over the lights: the browser then keeps the gesture. |
| `glow_pulse` | true | Slow breathing glow for lit lights, desynchronised from one orb to the next. Full tier only. |
| `show_names` | true | Names under or beside the orbs. |
| `show_state` | true | The brightness text (`72%`, `On`, `Off`, `Unavailable`). |
| `show_count` | true | The count in the heading: `3 of 5 on` (`On` or `Off` for one light). |
| `show_master` | true | The room switch chip (`All off` / `All on`), shown for two lights or more. |
| `picker` | `off` | `button`: a tune button on each light that can change colour or colour temperature; it opens brightness, a warm to cool slider, a colour wheel and palette chips for that light (only what the light can do). |

Per row options: `name`, `icon`, `color` (glow colour instead of the real one, any CSS colour), `tap_action` (instead of toggling), `hold_action` (instead of more-info).

A `switch` or `input_boolean` row that drives a light (a smart plug, a relay) is drawn with a lamp instead of Home Assistant's generic switch glyph when it has no icon of its own and its name or entity id says `light`, `lamp`, `lampe`, `bulb`, `spot`, `sconce` or `chandelier` as a whole word (`mdi:lamp` for lamp, `mdi:ceiling-light` for the rest). Give the row an `icon` (`- entity: switch.hall_relay` with `icon: mdi:ceiling-light`) to choose yourself; an icon, or a device class other than `outlet` and `switch`, set in Home Assistant is always kept. The same applies in `doshy-room` (rows `{ entity, name, icon, color, ... }` take an `icon` too) and the other cards that draw an entity's own icon.

Elements (`elements.<id>`):

| Element | Groups | What it is |
| --- | --- | --- |
| `title` | text, icon, visibility | The heading. |
| `count` | text, box, visibility | The count. |
| `master` | text, box, anim, visibility, actions | The room switch chip. Its tap does the all on or off unless you give it an action. |
| `orb` | box, anim, visibility, actions | The sphere. Tap toggle, hold more-info by default. `color` here is the glow colour of every orb. |
| `glow` | box, anim, visibility | The halo behind the orb. |
| `ring` | line, visibility | The brightness ring (`width` is its thickness, `color` its colour). |
| `icon` | icon, anim, visibility | The icon on the orb. |
| `name` | text, visibility | The name. |
| `level` | text, visibility | The brightness text. |
| `row` | box, visibility | The surface of a list row, grid tile or chip, and of an orb item. |
| `tune` | icon, box, visibility | The picker button. |
| `picker` | box, visibility | The picker panel. |
| `temp` | line, visibility | The warm to cool slider (`width` is the track thickness, `color` the thumb colour). |
| `wheel` | box, visibility | The colour wheel. |
| `swatch` | box, visibility | The palette chips. |

Minimal:

```yaml
type: custom:doshy-lights
name: Lights
entities:
  - light.living_room
  - light.kitchen
  - light.hall
```

Fine tuned:

```yaml
type: custom:doshy-lights
name: Downstairs
area: living_room
layout: list
sort: on_first
picker: button
entities:
  - entity: light.kitchen
    name: Counter
    icon: mdi:ceiling-light
    color: '#ffd166'
    hold_action: { action: navigate, navigation_path: /lovelace/kitchen }
elements:
  count: { color: accent2 }
  ring: { width: 5 }
  name: { font_weight: 800 }
```

Rules (colour a name while a light is on):

```yaml
type: custom:doshy-lights
entities: [light.hall, light.desk]
rules:
  - entity: light.hall
    operator: '='
    value: 'on'
    element: name
    style: { color: '#ffd166' }
```

Notes and limits: dragging changes the brightness only; a light that is off turns on when dragged up (or right). The orb shows the value you set until Home Assistant reports it (at most 2.5 s). The picker needs a light that reports `supported_color_modes`. Colour temperature maps like mireds (equal moves look equal) and is rounded to 10 K.

### doshy-climate

A thermostat as a ring dial: 270 degrees, snapped to the thermostat's step, with step buttons, a heating or cooling glow, a current temperature marker, mode buttons, presets, fan modes, humidity, and two handles for a heat and cool range.

`type: custom:doshy-climate`

| Option | Default | What it does |
| --- | --- | --- |
| `entity` | required | A `climate` entity. |
| `humidifier` | none | A `humidifier` entity: adds its target humidity with plus and minus (steps of 5 %, `humidifier.set_humidity`) and a power button. |
| `dial_size` | 260 | Largest dial size in px (160 to 360). The dial fills the card up to this. |
| `min_temp`, `max_temp` | thermostat range | Limit the dial to a smaller range. |
| `step` | `target_temp_step`, else 0.5 (1 in Fahrenheit) | The step of the dial and the buttons. |
| `show_current` | true | The current temperature marker on the ring and the `Now 20.4` line. |
| `show_steps` | true | The plus and minus buttons. |
| `show_modes` | true | One button per `hvac_modes` entry (`climate.set_hvac_mode`). |
| `show_presets` | true | Chips for `preset_modes` when the thermostat has them (`climate.set_preset_mode`). |
| `show_fan` | true | Chips for `fan_modes` when it has them (`climate.set_fan_mode`). |
| `show_humidity` | true | `current_humidity` (or the humidifier's) in a line under the dial. |
| `aura` | true | A soft glow behind the dial in the colour of what the device is doing (orange heating, blue cooling). It breathes at the full tier only. |

States: a thermostat in `heat_cool` that has `target_temp_low` and `target_temp_high` gets two handles (heat orange, cool blue); drag the nearer handle, or select one with the Heat and Cool pills and use plus and minus. The handles never cross. `off` greys the ring and shows `Off`; `unavailable` shows `Unavailable`; both disable the dial and the buttons (the mode buttons still work when off).

Elements:

| Element | Groups | What it is |
| --- | --- | --- |
| `title` | text, icon, visibility | The heading. |
| `dial` | line, visibility | The track of the ring. |
| `progress` | line, anim, visibility | The filled arc (`width`, `color`, `glow`). |
| `handle` | line, anim, visibility | The handle (`color` is the ring colour of the handle, `width` its thickness). |
| `marker` | line, visibility | The current temperature marker. |
| `aura` | area, anim, visibility | The glow behind the dial. |
| `target` | text, anim, visibility | The big temperature (a `text` template replaces the live number). |
| `current` | text, visibility | The `Now` line. |
| `status` | text, visibility | `Heating`, `Cooling`, `Idle`... |
| `step` | box, icon, visibility | The plus and minus buttons. |
| `mode` | box, text, visibility | The mode buttons. |
| `preset` | box, text, visibility | The preset chips. |
| `fan` | box, text, visibility | The fan chips. |
| `humidity` | text, box, visibility | The humidity line. |

Minimal:

```yaml
type: custom:doshy-climate
entity: climate.living_room
```

Fine tuned:

```yaml
type: custom:doshy-climate
entity: climate.living_room
name: Living room
humidifier: humidifier.living
dial_size: 300
step: 1
elements:
  progress: { width: 18, glow: 60 }
  handle: { color: '#ffffff', width: 7 }
  target: { color: '#ffd166', font_size: 56 }
```

Rules (red status while heating):

```yaml
type: custom:doshy-climate
entity: climate.living_room
rules:
  - entity: climate.living_room
    attribute: hvac_action
    operator: '='
    value: heating
    element: status
    style: { color: '#ff5d5d' }
```

Notes and limits: temperatures are shown in the thermostat's own unit (`temperature_unit`, else the Home Assistant unit system). The dial shows the value you set until the thermostat reports it (4 s at most), so it does not jump back. A press on the ring moves the handle to where you drag; a plain tap on the ring does nothing (use the buttons).

### doshy-room

One room at a glance: its name, a second line (`2 of 3 lights on`), temperature and humidity chips, a presence indicator, a row of glowing light orbs, scene buttons, small tiles for anything else, on a background tinted by the mood of the room.

`type: custom:doshy-room`

| Option | Default | What it does |
| --- | --- | --- |
| `area` | none | An area id or name. Its lights, scenes, temperature sensor, humidity sensor and motion, occupancy or presence sensors are found for you (entity area, else device area). What you name below wins. A thermostat of the area stands in for a missing temperature or humidity sensor. |
| `temperature` | from the area | A temperature sensor. |
| `humidity` | from the area | A humidity sensor. |
| `presence` | from the area | A motion, occupancy or presence binary sensor. |
| `lights` | from the area | The lights, as entity ids. |
| `scenes` | scenes of the area | Scene buttons: rows `{ entity, name, icon, color, tap_action, hold_action }` for scenes, scripts, automations and buttons. |
| `entities` | none | Extra tiles: rows with the same options for anything: a switch, a sensor, a lock. A tap switches it, or opens its details when it cannot be switched. |
| `orb_size` | 44 | Orb diameter in px (28 to 72). |
| `show_orb_names` | false | Names under the orbs. |
| `show_chips` | true | The temperature and humidity chips. |
| `show_presence` | true | The presence indicator. |
| `show_lights` | true | The orb row. |
| `show_scenes` | true | The scene buttons. |
| `show_entities` | true | The extra tiles. |
| `tint` | true | Tint the background: the mixed colour of the lit lights (stronger when brighter), else warm from 26 degrees and cool under 17 degrees, else none. It fades over a second. |

The `area` setting needs `hass.entities` and `hass.areas` (Home Assistant fills them for dashboards); `hass.devices` is used when present. A card with no content says what to add.

Elements:

| Element | Groups | What it is |
| --- | --- | --- |
| `title` | text, icon, visibility | The room name (`name`, else the area name). |
| `subtitle` | text, visibility | The lights on line. |
| `temperature`, `humidity` | text, box, icon, visibility, actions | The chips (tap opens the details). |
| `presence` | text, box, icon, anim, visibility, actions | The indicator (a ping at the full tier while occupied). |
| `mood` | area, visibility | The tint (`color`, and `fill` is its strength 0 to 1). |
| `orb`, `glow`, `icon`, `name` | as in the lights card | The orbs. Tap toggles, hold opens the details. |
| `scene` | text, box, icon, anim, visibility, actions | A scene button (tap runs it). A scene that ran in the last 10 minutes is shown active. |
| `tile` | box, anim, visibility, actions | An extra tile. |
| `tile_icon`, `tile_name`, `tile_value` | icon, text | Its parts. |

Minimal:

```yaml
type: custom:doshy-room
area: living_room
```

Fine tuned:

```yaml
type: custom:doshy-room
name: Bedroom
lights: [light.bedroom, light.hall]
temperature: sensor.bedroom_temperature
presence: binary_sensor.bedroom_motion
scenes:
  - entity: scene.movie
    name: Cinema
  - script.goodnight
entities:
  - entity: fan.bedroom
    name: Fan
    color: '#6fd6c4'
orb_size: 52
elements:
  title: { color: '#ffd166' }
  scene: { radius: 8 }
```

Rules (blue chip when it is cold):

```yaml
type: custom:doshy-room
area: living_room
rules:
  - entity: sensor.living_temperature
    operator: '<'
    value: 17
    element: temperature
    style: { color: '#7ab8ff' }
```

### doshy-scenes

Posters for scenes, scripts, automations, buttons and input buttons. Each poster has a gradient made from its name (the same name always gets the same colours) or a colour or picture you choose. Tap runs it, the active one glows.

`type: custom:doshy-scenes`

| Option | Default | What it does |
| --- | --- | --- |
| `entities` | none | The posters: rows `{ entity, name, icon, color, picture, tap_action, hold_action }` or plain ids. |
| `layout` | `carousel` | `carousel` (snap scrolling, fading edges), `grid`, `list`, `chips`. |
| `sort` | `none` | `none`, `name`, `recent` (most recently run first, never run last). |
| `columns` | 2 | Posters per row, 2 to 6 (`grid`). |
| `poster_width` | 140 | Poster width in px, 90 to 260 (`carousel`). |
| `poster_height` | 104 | Poster height in px, 64 to 240 (`carousel`; also the minimum height in `grid`). |
| `show_names` | true | The name on the poster. |
| `show_icons` | true | The icon. |
| `show_last` | false | `5 minutes ago`: scenes and buttons keep the time as their state, scripts and automations as `last_triggered`. Refreshed every 30 s. |
| `active_minutes` | 10 | Home Assistant does not say which scene is applied, only when it ran: a scene or button that ran within this many minutes is shown active. 0 turns it off. A running script is always active. |
| `fade_edges` | true | The carousel fades at an edge only while there is more to scroll to. |
| `haptic` | true | A short buzz on tap, on phones that have one. |

Tap runs the entity: `scene.turn_on`, `script.turn_on`, `automation.trigger`, `button.press` / `input_button.press`. A per row `tap_action` replaces it.

Per row options: `name`, `icon`, `color` (any CSS colour, replaces the name colour), `picture` (an `https://` address or one starting with `/local/`, shown behind the name; other addresses are ignored), `tap_action`, `hold_action`.

Elements:

| Element | Groups | What it is |
| --- | --- | --- |
| `title` | text, icon, visibility | The heading. |
| `poster` | box, text, anim, visibility, actions | The poster. Tap runs it, hold opens the details. |
| `icon` | icon, anim, visibility | The icon. |
| `name` | text, visibility | The name. |
| `last` | text, visibility | The last ran line. |
| `badge` | icon, box, anim, visibility | The active badge. |

Minimal:

```yaml
type: custom:doshy-scenes
entities:
  - scene.movie
  - scene.morning
  - script.goodnight
```

Fine tuned:

```yaml
type: custom:doshy-scenes
name: Scenes
layout: carousel
sort: recent
show_last: true
poster_width: 180
poster_height: 120
entities:
  - entity: scene.movie
    name: Cinema
    color: '#8e5bff'
    icon: mdi:movie-open
  - entity: scene.morning
    picture: /local/morning.jpg
elements:
  poster: { radius: 22 }
  name: { font_weight: 800 }
```

Rules (colour a name when a scene has ever run):

```yaml
type: custom:doshy-scenes
entities: [scene.dinner]
rules:
  - entity: scene.dinner
    operator: '!='
    value: unknown
    element: name
    style: { color: '#ffe38a' }
```

Notes and limits: with no entities the card says so. An unavailable entity is greyed out (it can still be opened with hold). Poster text is white over the poster (a darkening layer keeps it readable on bright colours); in `list` and `chips` the text follows the Look.

## What only a real Home Assistant confirms

Entity icons (`ha-state-icon`, `ha-icon`), the editor forms (`ha-form`, the action editor, entity and icon pickers), `hass.areas`, `hass.entities` and `hass.devices` contents, the state timing of real devices (slow Zigbee lights), `navigator.vibrate` on a phone, and `hass-more-info` opening the real dialog. The fake page (`scripts/lovelace-fake`) stands in for these.
