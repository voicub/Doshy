# Doshy media, weather, people and cover cards

Four native Lovelace cards of the Doshy bundle (`custom_components/doshy/www/cards/doshy-cards.js`): a now playing card, a weather card, a people card and a covers card. They share the card model of every Doshy card (Look, element styles, rules, templates, actions, Eco tier): see `docs/lovelace-cards.md`. This page lists what is specific to them.

What every card here also accepts (the shared model, listed once):

| Key | Default | What it does |
| --- | --- | --- |
| `type` | required | `custom:doshy-media`, `custom:doshy-weather`, `custom:doshy-people` or `custom:doshy-covers` |
| `name`, `icon` | the entity | The title and icon some layouts show |
| `look` | the integration default | The Look: preset, palette, card style, shape, type, effects |
| `theme` | `auto` | `auto`, `light` or `dark` |
| `performance` | `auto` | `auto`, `eco` or `full`. Eco: no animation, no blur, slow clocks. `auto` is Eco under reduced motion |
| `height` | none | A minimum height in px |
| `templating` | `simple` | `simple` evaluates `{{ ... }}` in the card, `jinja` asks Home Assistant |
| `elements` | none | Style of one part, by element id (listed per card below) |
| `rules` | none | If an entity state or attribute meets a test, restyle an element |
| `visibility` | always | Conditions under which the card is shown |
| `tap_action`, `hold_action`, `double_tap_action` | element default | Home Assistant actions plus `doshy-scene` |

Every element accepts the style fields of its groups (`text`: text, color, font family, size, weight, letter spacing, align; `icon`: icon, picture, color, size; `box`: background, padding, radius, border, border color, shadow, glow, blur; `line`: color, width, dash, glow; `area`: color, fill, gradient; `anim`: animation, speed; `visibility`: visible, opacity; `actions`: tap, hold, double tap). The editor shows exactly the groups an element has.

Eco and reduced motion: all motion is CSS under the full tier only. Eco draws the same pictures still (a still orb, no drifting artwork, no marching ring), skips the artwork blur (a generated gradient instead) and ticks the progress clock every 5 seconds.

### doshy-media

`type: custom:doshy-media`. A now playing card for a `media_player`: the artwork blurred behind a sharp artwork tile (the `entity_picture` path of Home Assistant is used as it is, it is the same origin; without artwork a stable gradient made from the title stands in), title, artist, album, a progress bar with a live position, previous, play and pause, next, shuffle, repeat, a volume slider with mute, source and sound mode chips, a group badge and a power button. Layouts: `full` (from 520 px wide the artwork sits left of the text), `compact` (a short row with a thin progress bar) and `mini` (a slim bar with a hairline progress). An idle or off player shows "Nothing playing" or "Off"; an unavailable one "Unavailable".

How it behaves:

- The position is `media_position` plus the time since `media_position_updated_at` while the player plays, never past `media_duration`. The card repaints once a second while playing and on screen (every fifth second in Eco), and not at all while paused, idle or off.
- Controls follow `supported_features`: seek needs SEEK, the volume slider VOLUME_SET, mute VOLUME_MUTE, previous and next the track bits, shuffle SHUFFLE_SET, repeat REPEAT_SET, source chips SELECT_SOURCE, sound mode chips SELECT_SOUND_MODE, the power button TURN_ON and TURN_OFF. A player that reports no bitmask gets every control.
- Seeking by tap or drag calls `media_player.media_seek` once, when you let go (`seek_position`). Dragging shows the target time at once.
- Dragging the volume calls `media_player.volume_set` at most once per `volume_throttle` ms and once more with the last value when you let go. The handle keeps the value you set for two seconds, until the player reports it, so it never jumps back.
- Buttons call `media_play_pause`, `media_previous_track`, `media_next_track`, `shuffle_set` (the opposite of now), `repeat_set` (off, all, one, off), `volume_mute`, `turn_on` or `turn_off`; chips call `select_source` and `select_sound_mode`. All target the card entity. A `tap_action` on a button element replaces its call.
- A picture that fails to load is dropped and the generated gradient is shown.

| Key | Default | What it does |
| --- | --- | --- |
| `entity` | required | The media player |
| `layout` | `full` | `full`, `compact` or `mini` |
| `show_background` | `true` | The blurred artwork behind the card (Eco: a gradient) |
| `show_album` | `true` | The album line (full) |
| `show_progress` | `true` | The progress bar |
| `show_time` | `true` | The elapsed and total time under the bar |
| `show_shuffle` | `true` | The shuffle button, when supported (full) |
| `show_repeat` | `true` | The repeat button, when supported (full) |
| `show_volume` | `true` | The volume slider (full) |
| `show_mute` | `true` | The mute button, when supported |
| `show_source` | `true` | Source chips, when supported (full) |
| `show_sound_mode` | `false` | Sound mode chips, when supported (full) |
| `show_group` | `true` | The badge with the number of grouped speakers |
| `show_power` | `true` | The power button, when supported |
| `max_chips` | `6` | The most chips per row (the selected one is always kept) |
| `volume_throttle` | `150` | ms between volume calls while dragging |
| `idle_text` | none | Text when nothing plays; templates work |

Elements: `background` (box, anim, visibility: `blur` is the artwork blur in px, `opacity` its strength), `art` (box, anim, icon, visibility, actions: `size` is the artwork size, tap opens more-info), `player` (text, visibility), `title` (text, anim, visibility, actions), `artist` (text, visibility, actions), `album` (text, visibility), `status` (text, visibility: the idle and off text), `progress` (line, box, visibility: color is the fill, background the track, width the thickness), `handle` (line, box, visibility: width is the diameter), `time` (text, visibility), `play`, `previous`, `next`, `shuffle`, `repeat`, `power`, `mute` (icon, box, anim, visibility, actions each), `volume` (line, box, visibility), `chips` (text, box, visibility), `chip_active` (text, box), `group` (text, box, visibility, actions), `card`.

Minimal:

```yaml
type: custom:doshy-media
entity: media_player.living_room
```

Fine tuned:

```yaml
type: custom:doshy-media
entity: media_player.living_room
layout: full
show_sound_mode: true
max_chips: 8
volume_throttle: 100
look:
  preset: cyber-neon
elements:
  art:
    radius: 28
    glow: 40
  title:
    font_size: 22
    color: accent2
  progress:
    color: "#ffd166"
    width: 8
  handle:
    width: 20
    glow: 60
  play:
    background: "#ffd166"
    color: "#101010"
    radius: 18
  chip_active:
    background: "#ffd166"
    color: "#101010"
```

Rules (tint the progress bar while the player is muted, hide the album for a radio):

```yaml
type: custom:doshy-media
entity: media_player.kitchen
rules:
  - attribute: is_volume_muted
    operator: "="
    value: true
    element: progress
    style:
      color: "#8e9aaf"
  - attribute: source
    operator: "="
    value: Radio
    element: album
    style:
      visible: false
```

Notes: the seek bar only reacts when the player reports a duration and supports SEEK. The position clock trusts the clock of the browser against the time Home Assistant wrote; a browser clock that is minutes off shows a shifted position until the next report. Tap actions on the artwork, title and artist default to more-info.

### doshy-weather

`type: custom:doshy-weather`. A weather card: an orb whose scene follows the condition (sun, night, clouds, rain, snow, storm, fog; partly cloudy and windy variants), the temperature, feels like, chips for humidity, wind, pressure and UV (coloured by the WHO scale), a wind compass, an hourly strip of 24 hours and a smooth forecast curve with highs, lows, icons and precipitation. Layouts: `orb` (the orb and readings), `compact` (one row), `forecast` (a short header and the forecast), `full` (everything; from 560 px wide the compass sits beside the readings).

How it behaves:

- Forecasts come from `weather/subscribe_forecast` through `hass.connection.subscribeMessage`, one subscription per type in use: `daily` (or `twice_daily`) for the curve and `hourly` for the strip. A type is only requested when the entity supports it (`supported_features`: 1 daily, 2 hourly, 4 twice daily) and the layout draws it. When a subscription fails, or the entity has no daily service, the card falls back to the legacy `forecast` attribute for the daily curve.
- Subscriptions start when the card is on screen, change with the config, and end when the card leaves the page or the entity changes. A card that leaves before Home Assistant answers ends the subscription as soon as it does.
- Units are the ones Home Assistant already converted the entity to: the card reads `temperature_unit`, `wind_speed_unit`, `pressure_unit`, `precipitation_unit` and `visibility_unit` from the attributes and falls back to `hass.config.unit_system`. Hour labels follow the 12 or 24 hour setting of the profile.
- Day or night for a clear sky: the `sun_entity` (`sun.sun`, below the horizon is night), else the clock.
- The wind bearing may be degrees or a cardinal text (`SW`).
- Hovering or touching a forecast column shows its high, low, condition and precipitation.
- A forecast wider than the card scrolls sideways (the hourly strip always does).

| Key | Default | What it does |
| --- | --- | --- |
| `entity` | required | The weather entity |
| `layout` | `full` | `orb`, `compact`, `forecast` or `full` |
| `forecast_type` | `daily` | `daily` or `twice_daily` (the day and the night of each day as one line) |
| `days` | `7` | Days in the curve (3 to 10) |
| `hours` | `24` | Hours in the strip (6 to 48) |
| `show_forecast` | `true` | The forecast curve |
| `show_hourly` | `true` | The hourly strip |
| `show_location` | `true` | The name |
| `show_feels_like` | `true` | The feels like line |
| `show_humidity` | `true` | The humidity chip |
| `show_wind` | `true` | The wind chip (the compass replaces it in `full`) |
| `show_pressure` | `true` | The pressure chip |
| `show_uv` | `true` | The UV chip, when the entity reports it |
| `show_compass` | `true` | The wind compass (full) |
| `show_precipitation` | `true` | Precipitation bars and text in the curves |
| `sun_entity` | `sun.sun` | Decides day or night for a clear or partly cloudy sky |

Elements: `location` (text, visibility), `orb` (box, anim, visibility, actions: glow, shadow and opacity of the orb; tap opens more-info), `temp` (text, anim, visibility), `condition`, `feels` (text, visibility), `chips` (text, box, visibility), `uv` (text, box, visibility: a colour here overrides the scale colour), `compass` (line, box, anim, visibility: color is the arrow), `curve_high` (line, anim, visibility), `curve_low` (line, visibility), `curve_band` (area, visibility), `day_label`, `day_temp`, `hour_label`, `hour_temp` (text, visibility), `day_icon`, `hour_icon` (icon, visibility: size is the icon size), `precip` (area, text, visibility: the bars and the text), `card`.

Minimal:

```yaml
type: custom:doshy-weather
entity: weather.home
```

Fine tuned:

```yaml
type: custom:doshy-weather
entity: weather.home
layout: full
days: 5
hours: 12
forecast_type: daily
elements:
  temp:
    color: accent2
    font_size: 64
  curve_high:
    color: "#ff5d8f"
    width: 4
  curve_low:
    color: "#5de0ff"
    dash: "4 4"
  curve_band:
    color: "#ff5d8f"
    fill: 0.3
  chips:
    radius: 6
```

Rules (a red, breathing temperature above 30 degrees):

```yaml
type: custom:doshy-weather
entity: weather.home
rules:
  - attribute: temperature
    operator: ">"
    value: 30
    element: temp
    style:
      color: "#ff5d5d"
      animation: breathe
```

Notes: orb motion (spinning rays, drifting clouds, falling rain and snow, lightning, twinkling stars, drifting fog) runs only at the full tier. The plot is drawn for the width the card has when it paints and redrawn when the card is resized.

### doshy-people

`type: custom:doshy-people`. Avatars with a ring that shows where someone is: green for home, grey for away, violet for a named zone, amber and marching with a car badge while driving, dashed grey when unknown. A picture (`entity_picture`, or the `picture` option) or initials, a battery badge, the zone name, the distance from home and how long the person has been in this place. Layouts: `row` (centered, scrolls sideways when full), `grid` (tiles), `list` (rows) and `stack` (overlapping avatars with a one line summary such as "2 home, 1 away"). Tapping an avatar or a name opens more-info.

How it behaves:

- A person is read from the person entity and the device tracker behind it (`source`, else the first of `device_trackers`, else the `tracker_entity` option). Position comes from the person, else from the tracker; the battery from the `battery_entity` option, the person's `battery_level`, or the tracker's `battery_level` or `battery` (`battery_charging` adds a plus sign).
- Distance is the haversine distance from the home zone (`home_zone`, `zone.home`) to the person's latitude and longitude, shown only when away. It is written in km or miles by `hass.config.unit_system.length` (`distance_unit` overrides): `850 m`, `3.4 km`, `12 km`, `300 ft`, `0.4 mi`. When the zone has no position, the latitude and longitude of the Home Assistant configuration are used.
- The zone text is the name of the home zone for home, "Away" for not_home, the zone name for any other zone, "Unknown" otherwise.
- Driving is decided from the tracker or person attribute `activity` (automotive, driving, in vehicle), or a `speed` of 4 m/s (about 14 km/h) or more while away. It is a heuristic: a phone that reports neither shows plain away.
- The "for 3 h" text and distances repaint once a minute while the card is on screen.
- A picture that fails to load is replaced by initials.

| Key | Default | What it does |
| --- | --- | --- |
| `entities` | none | Person or device tracker entities (ids or `{ entity, ... }` rows) |
| `people` | none | Per person options (below); a person listed here is added to the card |
| `layout` | `row` | `row`, `grid`, `list` or `stack` |
| `avatar_size` | layout default (64, 48 in grid and list, 56 in stack) | Avatar size in px (32 to 120) |
| `sort` | `config` | `config`, `home_first` or `name` |
| `show_name` | `true` | The name |
| `show_status` | `true` | The zone text |
| `show_distance` | `true` | The distance from home when away |
| `show_battery` | `true` | The battery badge |
| `show_last_seen` | `true` | The time in this place (list and grid) |
| `distance_unit` | `auto` | `auto`, `km` or `mi` |
| `home_zone` | `zone.home` | The zone that counts as home |
| `color_home`, `color_away`, `color_zone`, `color_driving`, `color_unknown` | `#3ddc84`, `#8e9aaf`, `#a78bfa`, `#ffb020`, `#6b7280` | The ring colour for each status |

Per person options (`people:` rows): `entity` (required), `name`, `picture` (a path, a web address or an image data address), `color` (ring colour for any status), `tracker_entity`, `battery_entity`, `hide_battery`, `hide_distance`, `hide_zone`.

Elements: `avatar` (icon, box, anim, visibility, actions: `size` is the avatar size), `ring` (line, anim, visibility: width is the thickness, dash the pattern), `initials` (text), `name` (text, visibility, actions), `status`, `distance`, `last_seen` (text, visibility), `battery` (text, box, anim, visibility), `summary` (text, visibility), `card`. A rule without `entity` is tested against each person on their own, so it restyles exactly the people it holds for; a rule with an `entity` tests that entity for everyone.

Minimal:

```yaml
type: custom:doshy-people
entities:
  - person.anna
  - person.mark
```

Fine tuned:

```yaml
type: custom:doshy-people
layout: list
sort: home_first
distance_unit: mi
color_home: "#00e5ff"
entities:
  - person.anna
  - person.mark
people:
  - entity: person.mark
    name: Marcus
    color: "#ff5d8f"
    hide_battery: true
  - entity: person.kid
    battery_entity: sensor.kid_phone_battery_level
elements:
  ring:
    width: 6
  name:
    font_weight: 800
```

Rules (an orange zone text for everyone who is away; every person is tested on their own):

```yaml
type: custom:doshy-people
entities: [person.anna, person.mark]
rules:
  - operator: "="
    value: not_home
    element: status
    style:
      color: "#ffb020"
```

### doshy-covers

`type: custom:doshy-covers`. Blinds, shutters, roller shades, curtains, awnings, gates and garage doors, each with a picture that you drag to set the position and that previews the result while you drag, open, stop and close buttons, a tilt slider, and a bar to open, stop or close all of them. The kind comes from the device class (blind, shutter, shade, curtain, garage, door, awning, gate, window, damper) or from the per cover `kind` option. Layouts: `cards` (a big picture per cover, the picture is the slider), `list` (a row with a small picture, a position slider and the buttons) and `compact` (a slim row).

How it behaves:

- Dragging the picture (or the slider in list and compact) calls `cover.set_cover_position` (`position`) at most once per `throttle` ms and once more with the last value when you let go; a tap sets the position it touched. Blinds, shutters, shades, awnings and garage doors are dragged up and down (the lower edge follows the finger), curtains and gates sideways; `drag` overrides this.
- The tilt slider calls `cover.set_cover_tilt_position` (`tilt_position`) the same way, and tilts the slats of a blind picture.
- Open, stop and close call `cover.open_cover`, `cover.stop_cover` and `cover.close_cover`; the bar calls them once for all covers that support the action.
- Controls follow `supported_features`: the slider needs SET_POSITION, stop needs STOP, tilt needs SET_TILT_POSITION. A cover without a position (only open and close) has no slider: the picture shows open (100), closed (0) and half way while it moves, and the buttons do the work. Without a bitmask, a numeric `current_position` or `current_tilt_position` turns the matching control on.
- While a cover is opening or closing the picture shows a moving sweep (full tier) and the position text says "Opening, 40%". The state is always in words as well, so Eco loses nothing.
- Covers that report 100 when closed: `invert_position` (all) or `invert` (one). The picture, the text and the service call all follow it.
- The handle keeps the value you set for two seconds, until Home Assistant reports it.

| Key | Default | What it does |
| --- | --- | --- |
| `entities` | none | Cover entities (ids or `{ entity, ... }` rows) |
| `covers` | none | Per cover options (below); a cover listed here is added to the card |
| `layout` | `cards` | `cards`, `list` or `compact` |
| `drag` | `auto` | `auto`, `vertical` or `horizontal` |
| `show_name` | `true` | The name |
| `show_state` | `true` | The position text |
| `show_buttons` | `true` | Open, stop and close (compact has no stop) |
| `show_tilt` | `true` | The tilt slider, when supported |
| `show_group` | `true` | The all covers bar (two or more covers) |
| `invert_position` | `false` | Position counts the other way, for every cover |
| `throttle` | `250` | ms between position calls while dragging |

Per cover options (`covers:` rows): `entity` (required), `name`, `kind` (`blind`, `shutter`, `shade`, `curtain`, `garage`, `awning`, `gate`), `invert`.

Elements: `graphic` (box, anim, visibility, actions: the picture fills its cell; the tap action works in list and compact, in cards a tap sets the position), `frame` (line, visibility: the window frame colour and width), `sky` (area, visibility: the view behind the cover), `shade` (area: the colour and `fill` of the blind, curtain or door), `name` (text, visibility, actions), `state` (text, visibility), `btn_open`, `btn_stop`, `btn_close` (icon, box, anim, visibility, actions), `slider` (line, box, visibility), `handle` (line, box, visibility), `tilt` (line, box, visibility), `group` (text, box, visibility), `group_btn` (icon, box, anim, visibility, actions: the three all covers buttons), `card`.

Minimal:

```yaml
type: custom:doshy-covers
entities:
  - cover.living_blinds
  - cover.garage
```

Fine tuned:

```yaml
type: custom:doshy-covers
layout: cards
drag: auto
entities:
  - cover.living_blinds
  - cover.salon_curtain
covers:
  - entity: cover.salon_curtain
    name: Salon
    kind: curtain
elements:
  shade:
    color: "#6c5ce7"
  sky:
    color: "#0b1d3a"
  frame:
    color: "#ffd166"
    width: 4
  btn_open:
    color: "#3ddc84"
  btn_close:
    color: "#ff5d5d"
```

Rules (a red frame on every cover that is open; every cover is tested on its own):

```yaml
type: custom:doshy-covers
entities: [cover.garage, cover.living_blinds]
rules:
  - operator: "="
    value: open
    element: frame
    style:
      color: "#ff5d5d"
```

Notes: the picture is a drawing of the cover, not a photo; its colours come from the `shade`, `sky` and `frame` elements. Dragging a picture needs a pointer or a finger: with a keyboard use the arrow keys on the focused picture (5 percent per press), Home and End.

### Verifying without Home Assistant

The scenarios in `scripts/lovelace-fake/scenarios/media.js` draw every layout and state on the fake Lovelace page (see `docs/lovelace-cards.md`, "Verifying without Home Assistant"): `media-full`, `media-states`, `media-compact`, `media-styled`, `media-eco`, `media-wide`, `weather-full`, `weather-orbs`, `weather-compact`, `weather-forecast`, `weather-legacy`, `weather-styled`, `people-row`, `people-grid`, `people-list`, `people-stack`, `people-styled`, `covers-cards`, `covers-list`, `covers-compact`, `covers-few`, `covers-styled`. The fake entities live in `scripts/lovelace-fake/media-family.js`. The fake page cannot show Home Assistant's own `ha-icon`, the real `weather/subscribe_forecast` timing, real artwork tokens, or a real tracker feed; those only a real Home Assistant confirms.
