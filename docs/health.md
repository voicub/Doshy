# Health of the people in the home

Steps, heart, sleep and body readings of the people in the home, from the phones and any other health sensor Home Assistant has. **Tools > Insight > Health** (also the command palette, and the **Health** button of a person in Who is where). Read only: nothing is written to Home Assistant, and **Doshy stores no health value**: every number is read live from Home Assistant's states and its own history. For information only, not medical advice.

## What it shows

Per person, only what exists:

- **Rings** for today (steps, active energy, exercise, stand hours, floors, distance, last night's sleep, water) against a goal: the one your phone reports (Move, Exercise and Stand goals), else a usual one, else yours (**Goals**). The arc fills once when it appears; on Eco and with reduced motion it is simply drawn.
- **Readings**: heart rate now with its range over 24 hours and a hairline, resting and walking heart rate, heart rate variability, VO2 max, blood oxygen, respiratory rate, blood pressure, temperatures, glucose, weight, body fat, lean mass, pace, cadence, the last workout.
- **Heart rate bands** for the last 24 hours (five bands as a share of a highest heart rate you can set; a display of where the day went, not a score).
- **Last night**: time asleep against the goal, in bed, score, bedtime and wake time, the stages as one bar (deep, core, REM, awake) and the last seven nights.
- **Trends** (7 or 30 days, one history request for everybody): daily bars with the goal line, averages, lowest and highest, how many days in a row the goal was met, and drift of resting heart rate, heart rate variability and weight in plain words ("steady", "up 2 bpm").
- **Freshness**: what the phone is doing now (walking, running, cycling, in a vehicle, still), how long ago it last reported and its battery. After hours of silence the panel says the numbers may be older than the real thing; a total from before this local midnight is marked "from yesterday".
- **Replay**: at a past moment (History bar) the panel shows that moment, rebuilt from the history of the sensors; where a sensor has nothing at that moment it says so.

The marker of a person in the 3D view and the **Who is where** list show a small glyph with what the phone says (Settings of the panel: off switch is `activityGlyphs`). Nothing else of health is on the scene.

## What Home Assistant provides (from the Companion app docs)

[companion.home-assistant.io/docs/core/sensors](https://companion.home-assistant.io/docs/core/sensors/), checked for this feature:

- **iOS Apple Health sensors** exist. Every one is **off until you turn it on**: Companion app > Settings > Companion app > Sensors > **Apple Health Sensors**, switch on the ones you want (or "Enable all"), then allow access in the Apple Health screen. Apple never tells an app whether access was denied: a sensor with no data or no access is `unavailable`. With several servers, choose per server.
- Names (prefixed with the device name, `_2` when taken): `health_steps`, `walking_running_distance` (km), `active_energy`, `resting_energy` (kcal), `flights_climbed`, `exercise_time` (min), `vo2_max`, `move_goal`, `exercise_goal`, `stand_goal`, `stand_hours` (the last four are marked BETA and need an Apple Watch and a recent app), `weight`, `body_fat_percentage`, `lean_body_mass`, `height`, `heart_rate`, `resting_heart_rate`, `walking_heart_rate_average`, `heart_rate_variability`, `blood_pressure_systolic` and `_diastolic`, `water`, `respiratory_rate`, `blood_oxygen`, `sleep_duration`, `in_bed`, `awake`, `core_sleep`, `deep_sleep`, `rem_sleep` (last night: a night runs 6 pm to 6 pm; the stages need a source that records them, such as an Apple Watch), `body_temperature`, `basal_body_temperature`, `blood_glucose`. Totals are since local midnight; readings are the newest within a window (24 hours for heart rate, 7 days for resting heart rate, 365 days for weight). iOS updates them when it allows (about every 30 seconds after new data, when the app runs, and in the background at iOS's pace); a locked phone keeps the previous value.
- The older **motion sensors** are separate: `steps`, `distance`, `floors_ascended`, `floors_descended`, `activity` (Stationary, Walking, Running, Automotive, Cycling), `average_active_pace`, `current_pace`, `current_cadence`, `pressure`. They are what the owner's phones had before Health was turned on.
- **Android** has Health Connect sensors (`health_connect_daily_steps`, `health_connect_heart_rate`, `health_connect_sleep_duration` ...).

## How Doshy finds a person's sensors

By **name, unit and device class**, from any source (`src/features/health/domain/health-discovery.utils.ts`, the table is `health-metrics.constants.ts`):

1. An entity's name is matched to a metric by its end (`..._health_steps`, `..._resting_heart_rate`); the longest name wins (`resting_heart_rate` is not `heart_rate`), a trailing `_2` is Home Assistant's index and is ignored, `health_steps` beats the pedometer `steps` of the same phone. A unit that does not fit lowers the confidence; the units m, km, mi, kg, lb, kcal, kJ, min, h, bpm, %, ms, steps and more are converted. If the name says little, the friendly name, the unit or the device class can still give a **guess**.
2. It is tied to a person, best first: the **registry device of the person's phone** (the person's `device_trackers`, then the device's other entities), the **phone's name** (`voicus_iphone` for the tracker `voicus_iphone_2`), the **person's own name** (also `voicus_iphone` for Voicu: a possessive "s" counts), the sensor's friendly name, the name of its device, or being the **only person** in the house. Two people with the same first name are not told apart by it.
3. When several fit, a sensor that says something beats a silent one, then the score, then the one whose `_2` index is the phone's.
4. Sensors with nobody's name in them (`sensor.withings_weight`, `sensor.oura_sleep_score`) are **not assigned**; they are offered under **Choose sensors** ("not tied to anybody").

**What Doshy found** lists each sensor, how sure Doshy is (sure, likely, a guess, your choice) and why, with no values, and what is missing and how to get it. **Choose sensors** sets any metric by hand: Automatic, Do not use anything, one of the candidates or another sensor id. The choice is saved on this device and changes nothing in Home Assistant.

For the owner's shapes: `sensor.voicus_iphone_steps_2`, `_distance_2`, `_floors_ascended_2`, `_activity_2`, `_current_cadence`, `_average_active_pace` follow `device_tracker.voicus_iphone_2`; `sensor.szilvia_szabinas_iphone_steps` (unavailable) follows `device_tracker.szilvia_szabinas_iphone`, listed as "no reading".

## Privacy

- **Not shown** on guest links (a guest link drops health entities even with live states on), the wall display and screensaver (the panel closes when the screensaver starts), the mobile dashboards, plan files and exports. The boundary is a test (`test/features/health/privacy-boundary.test.ts`): only the owner's dashboard shell, the person marker and Who is where import the feature.
- **Never stored**: no table, no file; only configuration is saved (`housey-health`: who shows, goals, which sensor is which, units, hide values, glyphs). Backups carry that configuration, never a value.
- **Hide values until tapped**: values show as a dash and are not in the page at all until **Show values** (per person). Automatic on a kiosk or touch panel, your switch otherwise. While hidden the activity glyph is off too.
- **Per person**: **Hide X's health** removes the person everywhere (bring them back at the foot of the panel).
- **Who is where > Counts only** hides identities and so health.
- Entity pickers, the entity browser and the command palette say "health data" instead of the value of a health sensor. No console output, no URL, no error text carries a value. Lovelace cards and mobile cards you build yourself on a health sensor are your own choice.

## Getting more data

| Source | How |
|---|---|
| iPhone | Companion app > Settings > Companion app > Sensors > Apple Health Sensors (above). Heart rate, sleep stages, energy and the goal sensors need an Apple Watch or another source writing to Apple Health. |
| Android | Companion app, Manage sensors, Health Connect sensors. |
| Health Auto Export app (iOS) | Its own **Home Assistant** destination publishes metrics as `hae.<automation name>_<metric>` states (entity domain `hae`, via `POST /api/states` with a long-lived token): name the automation after the person (`voicu`, giving `hae.voicu_step_count`) and Doshy ties it to them. It runs only while the phone is unlocked and iOS allows background runs. History for these states is the recorder's (no long-term statistics). A community integration, `hae_ingest`, publishes `sensor.health_auto_export_*` from the app's REST API automation instead; one integration cannot say whose data it is, so choose the sensors by hand. |
| Vendors | Withings, Oura, Garmin Connect, Fitbit, Xiaomi scale and others through their Home Assistant integrations. Name or place the device after the person, or choose the sensor by hand. |

A template sensor is enough for any source that can post to a webhook. Trigger-based, named after the person so it is found:

```yaml
template:
  - trigger:
      - trigger: webhook
        webhook_id: health_voicu_steps   # a long random id; local_only keeps it on your network
        local_only: true
    sensor:
      - name: "Voicu steps"
        unique_id: voicu_health_steps
        unit_of_measurement: steps
        state_class: total_increasing
        state: "{{ trigger.json.steps | int(0) }}"
```

Post `{"steps": 4200}` to `/api/webhook/health_voicu_steps`. The sensor is `sensor.voicu_steps`.

## Limits

- Not verified against a real iPhone or real health values; everything was built on fixtures and a fake Home Assistant with synthetic data.
- `/api/ha/states` carries `last_changed`, not `last_reported`, so a value that did not change looks older than it is; the phone's battery and last update sensors keep "phone 4 min ago" honest.
- The history layer holds about 10 days at 5 minute detail; older numbers exist only for sensors with a state class (long-term statistics). `hae.*` states have no statistics.
- A pet or a person without a phone shows "no health sensors found".
- A past moment is rebuilt from hourly buckets: a total at that moment is the highest reading of its hour.
- Floors descended, `height`, glucose thresholds and any judgement of a number are not shown; ranges are display bands only.

## For developers

`src/features/health/` (layers as in [architecture.md](architecture.md)).

- `domain/` (pure, shared with the native card [lovelace-cards-health.md](lovelace-cards-health.md) through `src/features/lovelace/domain/health.adapter.ts`): `health.model` (types, metric ids), `health-metrics.constants` and `health-metrics-body.constants` (the metric table), `health-entity.utils` (name parsing), `health-discovery.utils` (`discoverHealth(states, registry?, persons?, overrides?, only?)`), `health-summary.utils` (`summarise`), `health-units.utils`, `health-format.utils`, `health-goals.utils`, `health-trend.utils`, `health-person-trends.utils`, `health-sleep.utils`, `health-replay.utils`, `health-privacy.utils`, `health-settings.model`.
- `application/`: `health.store` (persisted configuration), `health-registry.store` (devices and entities, once, while open), `use-health`, `use-health-series` (one 30 day history request), `use-activity-glyphs`, `health-ui.store`, `health-tool.registry`.
- `presentation/`: `health.sheet` (lazy, mounted by the dashboard only while open), the parts (`health-person-section`, `health-ring`, `health-tiles`, `health-sleep-card`, `health-trends`, `health-bars`, `health-found`, `health-mapping-editor`, `health-goals-editor`, `activity-glyph`) and `health.css`.
- Also touched: `person.device_trackers` is now forwarded by the states route; the guest link, entity pickers and palette use `isHealthEntity`.
- A fake Home Assistant with synthetic health data: `node scripts/perf/fake-ha.mjs --health`.
- Tests: `test/features/health`.
