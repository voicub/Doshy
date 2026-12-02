# Occupancy: who is where

The people of the home are drawn as small figures in the room the sensors say they are in. This page is about the part that decides **where**: it fuses every presence, motion and radar sensor of a room, the room sensors of your phones and the doors into one answer with a confidence and a list of reasons. The figures themselves (colours, letters, the People sheet) are described in [presence.md](presence.md).

## What you see

- A named person is a figure with their letter and colour. Somebody the sensors see but nobody can name (a guest, or a person without a room sensor) is a **grey silhouette with a question mark**.
- A figure is drawn **solid** when we are sure, **a little transparent** when it is probably right (a sensor that went quiet a minute ago) and **faint** when it is a guess (a person who is home but no sensor says where). Below that it is not drawn.
- With a radar that reports positions the figure stands where the radar sees the person and follows them. Otherwise it stands near the sensor that fired last, on free floor, away from walls and furniture.
- When somebody moves to another room they walk there through the doors (Balanced and up, not with reduced motion), like in [presence.md](presence.md).
- **Who is where** (the pin button next to the people in the House now bar, or the command palette): a list such as "Anna: Kitchen, 3 min", how sure Doshy is, and a **Why?** under each line with the sensors behind it.
- **Layers > Presence sensors** shows the rooms that look occupied as a green wash (stronger = surer) and the cone of every presence sensor.

## Privacy

In **Who is where**:

| Setting | Effect |
| --- | --- |
| **Names** (default) | Figures wear the person's letter, the list says who. |
| **Counts only** | Everybody is a grey silhouette; the list says "Kitchen: 2 people"; no names and no reasons are kept in what is drawn. |
| **Never show X by name** | That person is a silhouette and "Someone" in the list while the others keep their names. |

The settings are saved on this device with the other display settings (`housey-occupancy`). Nothing is sent anywhere. The master switch **People in the home** (Display) still turns every figure off.

## How the model decides

Everything is plain rules (`src/features/occupancy/domain`), no learning.

1. **Signals.** For every room: the presence or motion sensors it lists (Link, Presence sensors), else the presence sensors of its Home Assistant area; presence sensors standing in the room as plan items; radar targets (below); doors that moved in the last 60 seconds. `unknown` and `unavailable` say nothing.
2. **Belief per signal.** A sensor that reads "on" gives its full weight. One that went "off" gives that weight times 0.5 to the power of (seconds since / half-life):

   | Sensor | Weight while on | Half-life after |
   | --- | --- | --- |
   | radar target (sees a body at a position) | 0.97 | 8 s |
   | presence / occupancy (mmWave) | 0.95 | 15 s |
   | motion (PIR) | 0.80 | 120 s |
   | a door that moved a moment ago | 0.20 | 45 s |

   The half-lives are the calibration knob: **How long a quiet room stays occupied** (Short, Normal, Long) multiplies all of them by 0.5, 1 or 2. A motion sensor cannot see somebody sitting still, which is why it keeps a room for minutes.
3. **Combine.** Confidence = 1 - the product of (1 - weight) over the signals (a noisy OR): two weak signals beat one. A room is *occupied* from 0.5; below 0.25 a figure is not drawn.
4. **Count.** The most of: the radar targets in the room, a `target_count` the sensor reports, and 1 when occupied.
5. **Who.** The presence feature gives every person their own answer: a room sensor (Bermuda, ESPresense, `mqtt_room`...), a fixed room, the last room seen, or the default room. A room sensor or a fixed room **stands** (confidence 0.9 and 1). A person who has only a guess is moved to the occupied room no named person is in when that is unambiguous: they are the only one unplaced and either one room is occupied or one beats the next by 0.15. Otherwise they stay where they were (0.3). More people in a room than names for them become anonymous silhouettes.

Every figure carries its evidence list; the **Why?** in the sheet shows it.

## Radar sensors with positions (mmWave)

For a sensor that reports where people are (ESPHome LD2450 style: `sensor.<device>_target_1_x` and `_y`, or a `targets` attribute with `x` and `y`), place the presence sensor from the catalog (**Sensors**: mmWave presence sensor ceiling or wall) and link it to its `binary_sensor` in the Home Assistant view. Doshy finds the coordinate sensors that share the device name by itself.

Select the sensor in the furniture or Home Assistant view. The inspector has **What it sees**:

- The sensor's **position and aim are the piece's own**: move and turn the piece. At rotation 0 it faces down the plan (like a camera).
- **Angle** and **Range** set the cone (ceiling sensors default to 360 degrees and 3.5 m, wall sensors 120 degrees and 6 m).
- **Radar numbers** (Advanced): the **unit** (taken from the radar's sensors when they say it, else millimetres), **Mirror left and right** and an **Extra turn** for radars whose forward is not the front of the piece.
- A green fan on the floor shows the view and a **white dot per person the radar reports**. Calibrate by walking across the room: the dot must follow you. Dots outside the cone are ghosts and are ignored.

All of it lives in the item's own fields (`x`, `y`, `rot` and params `fov`, `range`, `occUnit`, `occFlip`, `occTurn`), so it is part of undo, export, import and backup and no plan field is added.

## Replay

At a past moment (the History bar) the whole plan's states are the past ones and the model describes that moment: the same code runs with the replay cursor as the clock, so a motion sensor that went off two minutes before the cursor has decayed exactly as it would have. The people, their room sensors, the presence sensors and the radar coordinate sensors are added to what the time bar follows (the **Presence sensors** layer lists them). Figures are read-only: nothing here ever writes to Home Assistant.

What is not replayed exactly: positions from a `targets` attribute (only numeric coordinate sensors are in the history, one reading a minute for 24 hours), so a replayed radar figure moves in steps of a minute; a person without a room sensor shows in their last known room only while the page was open.

## Quality tiers

| Tier | Figures | Cost |
| --- | --- | --- |
| Balanced, Detailed, Ultra | 3D figure, walks between rooms, glides after a radar target, bob and sway | frames only while somebody moves |
| Light, Eco | a flat disc with the letter, standing still | nothing per frame; recomputed every 10 s and drawn only when a figure changes |

Reduced motion stops walks, glides, bobbing and grow-in at every tier. The fusion costs about 1 ms for 25 rooms and 2000 entities (`test/features/occupancy/domain/occupancy.perf.test.ts`).

## What you need

| You want | You need in Home Assistant |
| --- | --- |
| Rooms that know they are occupied | a presence, occupancy or motion `binary_sensor` per room (linked to the room, or in the room's area) |
| Named people in rooms | a room-presence sensor per person (Bermuda, ESPresense, `mqtt_room`), see [presence.md](presence.md) |
| Figures that follow a person | a radar that reports coordinates (ESPHome LD2450, a template sensor with `targets`) |
| Fast replay of those | the sensors in the recorder |

## Limits

- Phones that only say `home` or `away` cannot tell the room: those people wait in the busiest room or the last one, as a faint guess.
- A radar has ghosts and misses people in doorways; PIR sensors miss people who sit still. The half-lives are guesses that fit typical sensors, tune them with the hold setting.
- Two people in one room swap their targets when they cross: nothing tracks identity from the radar.
- Not verified on a real house, a real radar or a Raspberry Pi: the rules were checked on fixtures and in a browser against a fake Home Assistant.

## For developers

`src/features/occupancy/` (layers as in [architecture.md](architecture.md)); no server code and no I/O of its own.

- `domain/occupancy.model.ts`: the shapes (`Occupant`, `RoomOccupancy`, `Evidence`), the settings and their sanitiser, the thresholds. `occupancy-field.utils.ts`: what a sensor item sees and how radar coordinates become plan points. `occupancy-signals.utils.ts`: sensor readings per room. `occupancy-fusion.utils.ts`: the model table and the noisy OR. `occupancy-people.utils.ts`: who is where. `occupancy-place.utils.ts`: where a figure stands. `occupancy.utils.ts`: `computeOccupancy` (the whole pipeline), privacy, the list's words. `occupancy-entities.utils.ts`: the entities a replay must follow.
- `application/`: `occupancy.store.ts` (settings), `use-occupancy.ts` (`useOccupancy` for lists, `useOccupancyFigures` for the scene: a new object only when a figure changes), `occupancy-ui.store.ts`, `occupancy-commands.utils.ts`.
- `presentation/`: `occupancy-figures.tsx` (the 3D layer: it replaced the presence feature's own mount and draws through `presence/presentation/presence-avatar.tsx`), `sensor-field.tsx` (cone and radar dots), `sensor-options.tsx` (the inspector section), `occupancy.sheet.tsx`, `presence-sensors-layer.tsx` (the overlay layer).
- Reuses the presence feature (`resolveAll`, spots, walks), the plan's area map, `useTimeCursor` and the overlay registry of the time machine ([time-machine.md](time-machine.md)).
- Tests: `test/features/occupancy`.
