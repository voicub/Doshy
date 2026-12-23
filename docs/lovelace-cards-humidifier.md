# Doshy humidifier card: control a dehumidifier like a thermostat

One native Lovelace card, `doshy-humidifier`, for a dehumidifier or a humidifier. It is the humidity twin of the thermostat ring of [`doshy-climate`](lovelace-cards-home.md): drag the handle to the target humidity, see the room reading on a second marker and in the centre, switch the device on and off, pick one of its modes, and read its power, energy, temperature and water tank in chips. It shares the model of every Doshy card (see [lovelace-cards.md](lovelace-cards.md)): the Look, `elements`, `rules`, `visibility`, actions, templates, Eco and full performance tiers and the visual editor.

Service calls are the plain Home Assistant ones: `humidifier.set_humidity` (while you drag, at most every 350 ms, and a last one on release), `humidifier.turn_on` and `humidifier.turn_off`, `humidifier.set_mode`. A plain `switch` stands in for a device that has no humidifier entity.

## Gestures at a glance

| Part | Tap | Drag | Hold | Keyboard |
| --- | --- | --- | --- | --- |
| Ring (handle or the ring itself) | | sets the target humidity, snapped to `step` and the device range | | arrow keys step |
| Plus and minus | one step | | repeats, slow then faster | Enter or Space |
| Power button | switches the device on or off | | | Enter or Space |
| Mode chip | `humidifier.set_mode` | | | Enter or Space |
| Companion chip or tile | opens the details of its entity (the plug chip switches the plug) | | | Enter or Space |

On a touch screen only the ring drags; a finger on the numbers or anywhere else scrolls the page. Elements take their own `tap_action` and `hold_action`; a card level action applies to the title and the reading.

### doshy-humidifier

`type: custom:doshy-humidifier`

```yaml
type: custom:doshy-humidifier
entity: humidifier.office_dehumidifier
```

| Option | Default | What it does |
| --- | --- | --- |
| `entity` | | A `humidifier` entity (a dehumidifier or a humidifier, found by its `device_class`). A plain `switch` works too: it only switches on and off and shows the humidity sensor, and the ring variant becomes the stat one (a switch has no target to drag). |
| `variant` | `ring` | `ring` (the dial you drag), `compact` (one row: icon, readings, plus and minus, power), `stat` (a big reading, a thin bar with the comfort band, the target tick and the reading dot, a trend), `tiles` (a grid: reading, target, state, one tile per companion). |
| `step` | 5 | How far a plus, a minus or a drag moves the target, 1 to 20. On a device range narrower than 20 points the default is 1. |
| `min`, `max` | the device range | Narrow the target range (for example 35 and 65). Never wider than the device allows (`min_humidity`, `max_humidity`): a range with no room is ignored. |
| `dial_size` | 260 | The ring variant fills the card up to this many pixels (160 to 360). |
| `comfort` | `[40, 60]` | Two numbers, 0 to 100, rising: the reading is too dry below the first, too humid above the second and comfortable in between. A bad value is refused with a message that names the key. |
| `show_comfort` | true | The comfort band drawn on the ring and the bar, and the word (Too dry, Comfortable, Too humid) beside the reading. The word always carries the meaning; the colour of its dot only helps. |
| `humidity_sensor` | none | A second hygrometer (a `sensor`): shown as a "Room" chip, drawn as the day trend in the stat variant, and used as the reading when the device reports none. |
| `power`, `energy`, `temperature` | none | Sensors of the device's plug, shown as chips (or tiles): `Power 412 W`, `Energy 12.4 kWh`, `Temperature 21.3 C`. They show the value Home Assistant formats, so units follow your settings. |
| `tank_full` | none | A `binary_sensor` that is on when the water tank is full: a chip that says `Full` in amber, or `Not full`. |
| `connected` | none | A `binary_sensor` that is on while the device draws power through its plug: `Connected` or `Not connected`. |
| `fan` | none | A fan, a switch, a select or an input boolean of the device: a chip with its state (tap opens its details). |
| `plug` | none | The smart plug (a `switch`): a chip you tap to switch the plug. |
| `show_current` | true | The needle of the reading on the ring and the "Now 63 %" line (ring variant). |
| `show_steps` | true | The plus and minus buttons (ring, compact and tiles). |
| `show_power` | true | The power button. |
| `show_modes` | true | The mode chips, from the entity's `available_modes` (a device without modes shows none). They are disabled while the device is off. |
| `show_chips` | true | The companion chips and tiles. |
| `aura` | true | A soft glow behind the dial in the colour of drying (teal) or humidifying (the card accent). It breathes only at the full performance tier; Eco and reduced motion draw it still. |

What the dial says: the word in the centre is the device's `action` (`Drying`, `Humidifying`, `Idle`, `Off`; `On` when the device reports none, `Unavailable` when it does). While the device is off or unavailable the ring is not adjustable (no handle, plus and minus disabled) and says so in words. A value you just set stays on show for a few seconds until the device reports it.

The elements:

| Element | Groups | What it is |
| --- | --- | --- |
| `title` | text, icon, visibility | The heading. |
| `dial` | line, visibility | The ring track. |
| `band` | line, visibility | The comfort band drawn inside the track. |
| `progress` | line, anim, visibility | The filled arc up to the target. |
| `handle` | line, anim, visibility | The handle you drag. |
| `marker` | line, visibility | The needle of the current humidity. |
| `aura` | area, anim, visibility | The glow behind the dial. |
| `target` | text, anim, visibility | The target number in the centre. |
| `current` | text, visibility | The reading ("Now 63 %", or the big number of the stat variant). |
| `status` | text, visibility | The status word (Drying, Idle) and the status line of the compact and stat variants. |
| `comfort` | text, box, visibility | The comfort word. |
| `step` | box, icon, visibility | The plus and minus buttons. |
| `power` | box, icon, visibility | The power button. |
| `mode` | box, text, visibility | The mode chips. |
| `chip` | box, text, icon, visibility, actions | The companion chips. Tap opens the details of the chip's entity unless you give an action. |
| `tile` | box, text, visibility, actions | The tiles of the tiles variant. |
| `bar` | line, visibility | The humidity bar of the stat variant. |
| `line` | line, visibility | The trend line of the stat variant. |
| `area` | area, visibility | The trend area of the stat variant. |

## Examples

The dehumidifier of an office with its plug sensors (the entities of a smart plug that also reports power):

```yaml
type: custom:doshy-humidifier
entity: humidifier.office_dehumidifier
name: Dehumidifier
variant: ring
power: sensor.office_dehumidifier_power
energy: sensor.office_dehumidifier_energy
temperature: sensor.office_dehumidifier_device_temperature
connected: binary_sensor.office_dehumidifier_consumer_connected
plug: switch.office_dehumidifier
```

One row for a room summary:

```yaml
type: custom:doshy-humidifier
entity: humidifier.office_dehumidifier
variant: compact
```

A big reading with the day trend of a room hygrometer and a tank warning:

```yaml
type: custom:doshy-humidifier
entity: humidifier.office_dehumidifier
variant: stat
humidity_sensor: sensor.office_humidity
tank_full: binary_sensor.office_dehumidifier_tank
comfort: [45, 55]
```

A grid of readings:

```yaml
type: custom:doshy-humidifier
entity: humidifier.office_dehumidifier
variant: tiles
power: sensor.office_dehumidifier_power
energy: sensor.office_dehumidifier_energy
```

A plug without a humidifier entity (it only switches, and shows the room reading):

```yaml
type: custom:doshy-humidifier
entity: switch.garage_dehumidifier_plug
humidity_sensor: sensor.garage_humidity
power: sensor.garage_dehumidifier_power
```

Fine tuned (a thicker arc, a narrower range, a finer step, a red status while it dries):

```yaml
type: custom:doshy-humidifier
entity: humidifier.office_dehumidifier
dial_size: 300
step: 1
min: 35
max: 70
elements:
  progress: { width: 18, glow: 60 }
  handle: { color: "#ffffff", width: 7 }
  band: { color: "#ffd166", width: 5 }
  target: { color: "#ffd166", font_size: 56 }
rules:
  - attribute: action
    value: drying
    element: status
    style: { color: "#ff5d5d" }
```

## Layout in a sections view

`getGridOptions()` gives the ring 6 of 12 columns (at least 4) and `rows: auto`, so the card takes the height of its content; the compact variant is a full row (12 columns, at least 4); stat and tiles are 6 columns (at least 3). On a wide card (520 px and more) the ring sits beside its buttons and chips. On a ring narrower than 190 px the ticks, the comfort band and the capital letters of the status word give way to what fits. On a narrow card the chip labels fold away (the icon and the value stay, and the label is still read by a screen reader) and the compact row wraps its buttons under the name.

Phone behaviour, touch targets and the phone audit are in [lovelace-cards.md](lovelace-cards.md#phone-touch-and-safari). This card passes the audit at 320, 360, 390, 430 and 768 px with no high finding.
