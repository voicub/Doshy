# Doshy health card

One native Lovelace card of the Doshy bundle (`custom_components/doshy/www/cards/doshy-cards.js`): `doshy-health`, how the people of the home are doing, from the health sensors Home Assistant already has. It shares the card model of every Doshy card (Look, element styles, rules, templates, actions, Eco tier): see `docs/lovelace-cards.md`. This page lists what is specific to it. The same search and the same maths power the Health panel of the Doshy app (`docs/health.md`).

It is for information only: no diagnosis, no alarm, no advice, no target that says someone is doing well or badly. Every card ends with the line "For information only, not medical advice." (turn it off with `show_footer: false`).

### doshy-health

`type: custom:doshy-health`. One person or several, in one of five variants:

- `rings`: activity rings (steps, active energy, exercise, floors, distance by default; stand hours, sleep and water when you ask for them) with a legend that writes every number and its goal. Up to three rings show the first number in the middle.
- `summary`: one tile per metric (steps, distance, floors, heart rate and last night's sleep by default) with a hairline goal bar for the ones that have a goal.
- `sleep`: last night as hours and minutes, a stages bar (deep, core, REM, awake), bedtime and wake time when the source has them, and the last 7 or 30 nights as bars.
- `trend`: steps as daily bars with the goal as a dashed line and the goal streak; readings (heart rate, resting heart rate, heart rate variability) as a calm line of daily means. 7 or 30 days.
- `compact`: one line per person: avatar, name, a small steps ring, steps and heart rate.

How it behaves:

- **Nothing to configure for the sensors.** The card finds the health sensors of a person by itself, from any source, by name, unit and device class: the phone behind the person (the person's `source` tracker, `device_trackers`, and the registry device of the phone, so a name like `voicus_iphone` or a Home Assistant `_2` suffix does not matter), then the person's own name, then the friendly name, then the device name. A sensor that could belong to nobody (a scale called `sensor.withings_weight`) is never given to anyone by guess: the empty state names it (ids only) and `overrides` puts it where you want it.
- **It says what it has.** A person with no health sensors gets a plain message with what to turn on. A phone whose sensors are all `unavailable` (Apple Health reports `unavailable` when access was not allowed or there is no data yet) gets "not reporting" and the names of the sensors that are there. A person with some data shows what exists and leaves the rest out: no empty rings, no invented zeros.
- **Freshness.** The header says "Updated 4 min ago" (the newest report of any of the person's sensors, repainted once a minute while the card is on screen) and marks it when the phone has been silent for hours. A reading older than its usual limit, or a total since midnight that still holds yesterday's number (the phone has not reported today), has a dotted underline and says "An older reading" on hover.
- **Goals.** A ring's goal is your `goals` entry, else the phone's own goal sensor (Move, Exercise and Stand goals of the Fitness app), else a common default (8,000 steps, 5 km, 10 floors, 30 minutes of exercise, 400 kcal active energy, 12 stand hours, 8 hours of sleep, 2 litres of water). Goals are only for the rings and bars: nothing is judged.
- **Units.** `units: auto` follows Home Assistant's length unit: miles, pounds and Fahrenheit for imperial, kilometres, kilograms and Celsius otherwise. Readings in `kJ`, `lb`, `h`, `mi`, `mmol/L` and the like are converted from what the sensor says it reports.
- **History is asked for only when it is needed**: the `trend` and `sleep` variants read one history request for all the plotted sensors (cached, refreshed every ten minutes) and only for people whose values are showing. The other variants read nothing but the states Home Assistant already gave the card. The card needs the recorder for the plots; without it the plate says the history could not be read.
- A tap on a metric or a ring row opens Home Assistant's details of that sensor, a tap on the avatar or the name the person's. Hold and double tap take the usual actions.

Privacy:

- `hide_values: true` shows a dash instead of every number, no ring progress, no goal, no sleep stage, no activity word and no plot, and a **Show values** button per person (it hides them again after a minute, or when you tap Hide values). While hidden the card does not fetch history, does not open the sensor's details on tap, and ignores the card's style `rules` (a rule that turns a number red would tell which side of a limit it is on). A text template on a numeral is not run either.
- A card made from the card picker starts with `hide_values: true`, so the picker preview shows no health value. Turn it off in the editor when the dashboard is yours alone.
- **A Lovelace dashboard is visible to everyone who can open it.** `hide_values` keeps health out of a glance at a shared screen, it is not access control: a person who may see the dashboard may tap Show values, and anyone who may read the entities can read them in Home Assistant. Put health cards on a dashboard only the right people can open (Home Assistant restricts a dashboard to admins in its settings), or use the card's `visibility` with a `user` condition.
- The card is read only: it never calls a service, never writes to Home Assistant, and stores nothing. Values are read live from the states and from the recorder.

| Key | Default | What it does |
| --- | --- | --- |
| `entity` | none | The person (a `person.*` entity) |
| `entities` | none | More people: ids or `{ entity }` rows. At most 8 people per card |
| `variant` | `rings` | `rings`, `summary`, `sleep`, `trend` or `compact` |
| `layout` | `row` | With several people: `row` (side by side where they fit) or `stack` (one under the other) |
| `metrics` | the variant's own | The rings, tiles or plots, by metric id (list below). Ones nothing was found for are left out |
| `period` | `week` | The span of `trend` and of the nights in `sleep`: `week` (7 days) or `month` (30 days) |
| `goals` | none | Rows of `metric` and `value`, a daily goal for everyone on the card, in the base unit of the metric (below) |
| `overrides` | none | Rows that choose the entity of a metric by hand (below) |
| `units` | `auto` | `auto`, `metric` or `imperial` |
| `hide_values` | `false` | Dashes and a Show values button instead of numbers |
| `show_name` | `true` | The name |
| `show_avatar` | `true` | The avatar (the person's picture, else initials) |
| `show_activity` | `true` | What the phone's motion sensor says the person is doing (still, walking, running, cycling, in a vehicle) |
| `show_freshness` | `true` | "Updated 4 min ago" |
| `show_footer` | `true` | The line "For information only, not medical advice." |
| `ring_size` | `132` | The ring set's size in px (80 to 240) |
| `graph_height` | `64` | The height of a trend plot in px (40 to 200) |

Metric ids for `metrics` (numbers only): `steps`, `distance`, `floors`, `exercise`, `active_energy`, `resting_energy`, `stand_hours`, `water`, `pace`, `cadence`, `heart_rate`, `resting_heart_rate`, `walking_heart_rate`, `hrv`, `vo2_max`, `sleep`, `sleep_score`, `in_bed`, `awake`, `sleep_core`, `sleep_deep`, `sleep_rem`, `spo2`, `respiratory_rate`, `blood_pressure_systolic`, `blood_pressure_diastolic`, `body_temperature`, `basal_temperature`, `blood_glucose`, `weight`, `body_fat`, `lean_mass`. The rings come from `steps`, `active_energy`, `exercise`, `stand_hours`, `floors`, `distance`, `sleep` and `water`, in that order, outermost first.

Goals are in the base unit of the metric: steps, floors, **metres** for `distance`, kcal for `active_energy`, **minutes** for `exercise` and `sleep`, hours for `stand_hours`, millilitres for `water`.

`overrides:` rows: `person` (a person; empty: the first person of the card), `metric` (an id above, or any other id of the Doshy metric table), `entity` (any entity: a sensor of the Companion app, Health Auto Export, Withings, Garmin, Oura, a template sensor, an `input_number`) and `ignore: true` (use nothing for this metric: stops the guess). A choice always wins over the automatic one, and one entity is never given to two people automatically.

Elements: `avatar` (box, text, visibility, actions), `name` (text, visibility, actions), `activity` and `freshness` (text, visibility), one `ring_<metric>` per ring (`ring_steps`, `ring_active_energy`, `ring_exercise`, `ring_stand_hours`, `ring_floors`, `ring_distance`, `ring_sleep`, `ring_water`: line, anim, visibility; `width` is the thickness), `ring_track` (the grey part under the rings: line, visibility), `core` (the number in the middle of up to three rings), `tile` (one metric: box, anim, visibility, actions), `label`, `numeral`, `unit` and `goal` (text of a metric, `numeral` also anim), `bar` (the goal bar of a tile: area, visibility), `stages` (the sleep stages bar: box, area, visibility), `bars` (the bars of the nights and of daily totals), `line` and `area` (a trend line and the area under it), `trend` (a trend plate: box, visibility, actions), `reveal` (the Show values button: text, box, visibility), `empty` (the message when nothing was found: text, box, visibility), `footer` (text, visibility), `card`. A rule with an `entity` is tested against that entity: a rule on `sensor.annas_iphone_health_steps` can restyle `ring_steps` and `numeral`; a rule without one is tested against the entity of what it styles (the person for the name and avatar, the sensor for a ring or a tile).

Minimal:

```yaml
type: custom:doshy-health
entity: person.anna
```

Everyone, side by side, with the values hidden until tapped:

```yaml
type: custom:doshy-health
entity: person.anna
entities:
  - person.mark
variant: summary
metrics: [steps, heart_rate, resting_heart_rate, sleep]
hide_values: true
```

A week of steps and a month of resting heart rate, with a goal of 10,000 steps and a weight from a smart scale that Doshy cannot tie to a person by name:

```yaml
type: custom:doshy-health
entity: person.mark
variant: trend
period: month
metrics: [steps, resting_heart_rate, weight]
goals:
  - metric: steps
    value: 10000
overrides:
  - metric: weight
    entity: sensor.bathroom_scale_weight
```

Last night and the week of nights, in a restyled card:

```yaml
type: custom:doshy-health
entity: person.anna
variant: sleep
look: { preset: atelier }
elements:
  stages: { radius: 6 }
  numeral: { font_family: serif, font_size: 30 }
```

Restyle one ring from a rule, and hide the avatar:

```yaml
type: custom:doshy-health
entity: person.anna
show_avatar: false
elements:
  ring_steps: { color: "#ff5d8f", width: 10 }
  core: { font_family: mono }
rules:
  - entity: sensor.annas_iphone_health_steps
    operator: ">"
    value: 8000
    element: core
    style: { color: "#3ddc84" }
```

## Where the data comes from

The card shows what Home Assistant has. Nothing appears until a source puts health data into Home Assistant.

- **The Companion app on iPhone** has Apple Health sensors (Companion app 2025.5 and newer), all off by default: in the app, **Settings > Companion app > Sensors > Apple Health Sensors**, turn on the ones you want (or **Enable all**), then allow access on the Apple Health screen that opens. The sensors it adds (named after the phone, such as `sensor.annas_iphone_health_steps`): steps, walking and running distance, active and resting energy, flights climbed, exercise time, stand hours, VO2 max, the Move, Exercise and Stand goals (beta, need an Apple Watch and a recent app), weight, body fat, lean mass, height, heart rate, resting and walking heart rate, heart rate variability, blood pressure, water, respiratory rate, blood oxygen, last night's sleep (total, in bed, awake, core, deep, REM) and body and basal temperature and blood glucose. Totals are since local midnight, readings are the latest value in a window (24 hours to a year, depending on the sensor), and sleep is last night. A sensor stays `unavailable` while Apple Health has no data for it or access was denied. The older motion sensors (`steps`, `distance`, `floors_ascended`, `activity`, `average_active_pace`, `current_cadence`) from the phone's pedometer are found too. The Companion docs say sensors update when iOS lets the app run, so a reading can be hours old.
- **Health Auto Export** (a third party app) can post Apple Health data to Home Assistant over a webhook, REST or MQTT, with a sensor per metric. Name the sensors for the metric (`heart_rate`, `resting_heart_rate`, `sleep_duration`, `step_count`...) or choose them with `overrides`. The recipe with a sample is in `docs/health.md`.
- **Vendor integrations** (Withings, Garmin Connect, Fitbit, Oura, Xiaomi scales, Google Fit and others) give sensors whose names the search knows (`weight`, `resting_heart_rate`, `sleep_score`, `daily_steps`...). When the name does not carry a person, they are listed as belonging to nobody and a one line `overrides` puts them on a person.
- **Android** (Health Connect sensors of the Companion app) are found by name too.

Limits: the card reads one value per sensor (the latest) plus the recorder's history for the plots, so a metric that Home Assistant records without history (excluded from the recorder) cannot be plotted; sleep stage sensors that report words over time (asleep, core, deep) are read by the Health panel of the app, not by this card; the card shows a person's health only for the persons you list.

The scenarios in `scripts/lovelace-fake/scenarios/health.js` draw every variant and state on the fake Lovelace page (see `docs/lovelace-cards.md`, "Verifying without Home Assistant"): `health-rings`, `health-summary`, `health-sleep`, `health-trend`, `health-compact`, `health-people`, `health-hidden`, `health-empty`, `health-manual`, `health-styled`. The people and every value in them are made up (`scripts/lovelace-fake/health-family.js`); nothing real is read. What only a real Home Assistant can confirm: the real entity and person pickers of the editor, the registry devices of a real phone, the recorder's history of a real sensor, real Apple Health data and its update rhythm.
