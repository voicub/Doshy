# Thermal layers: room climate, heat leaks, why was it cold, overheating

Three layers of the Live view (the Layers sheet, see [time-machine.md](time-machine.md)) and two panels that turn the sensors and the history of Home Assistant into answers. Read only: nothing here changes a device. Code: `src/features/thermal` (domain, application, presentation) and the pure sun and room maths in `src/features/daylight/domain` (`outdoor-day.utils.ts`, `solar-gain.utils.ts`, `overheat.utils.ts`). Tests: `test/features/thermal`, `test/features/daylight/domain`.

## Room climate layer (`room-climate`, analysis)

Colours every room by one number: temperature, humidity, CO2, light, noise, occupancy (percent of time occupied) or power. Choose **Now** (live states; during a history replay these are the past) or an aggregate over **24h, 7d, 30d** from the history layer: average, lowest, highest, time above or below the comfort band. Rooms with no sensor or no data are grey.

- **Which sensor**: what the owner set on the room (Link panel: temperature, humidity, presence and power fields, plus CO2, light level and noise in `room.sensors`), else sensors placed on the plan inside the room, else sensors Home Assistant files under the room's area, by device class. One sensor for single metrics (the first), all of them for occupancy (any on is occupied) and power (summed). Alcoves belong to their parent room; garden rooms are skipped.
- **Per tier**: Eco, Light, reduced motion: flat colour per room. Balanced: the same, a little softer. Detailed, Ultra: a soft volume through the room, warmer at the ceiling than the floor (0.5 K per m, capped at 1.5 K; two stacked rooms meet at the slab). One merged mesh per level, no frame callback on any tier.
- **Hours by day panel**: one room, 24 hours by 7 days (local clock hours), each cell the average of that hour; tap a cell for "Why was it like this?" (temperature) or "Show the house then" (moves the History bar there).
- **Comfort band**: `plan.thermal.comfort` (default 19 to 24 C, 40 to 60 %, 1000 ppm), edited with undo.
- Resolution: Home Assistant keeps about 10 days in the recorder (default); older numbers come from long-term statistics (hourly, daily beyond 60 days) for sensors that have a state class. The controls say which resolution the range has.
- The older **Heat map** (`docs/insights.md`) is unchanged: it is a spatial blend between sensors for now; this layer is per room and has history.

## Heat leaks layer (`heat-leaks`, hidden layers)

Open windows and doors that face outside and have a contact sensor or cover linked in the plan: the room is tinted by the estimated loss, the opening is marked, and an arrow points into the room. The arrows only illustrate that cold air comes in. The leak list and "heat lost in the past 24 hours or 7 days" (kWh, and a cost when a price is set) are in the layer's controls.

Model (single-sided ventilation, good to about a factor of two): per open opening `Q = Cd A / 3 sqrt(g H dT / Tmean) + 0.025 A wind` m3/s with Cd 0.6, `A = openFraction * width * height`, H the opening height; flows add up and are multiplied by `ventScale`; air changes never exceed 20 per hour; heat `W = 1200 * Q * dT`. Nothing is counted when it is not warmer inside than outside. Knobs in `plan.thermal.leak`: how far windows open (0.5), loss correction (1), wind (2 m/s), price per kWh. Windows are matched to the room of their own storey (`opening-room.utils.ts`).

## Why was it cold (panel)

Pick a room and a moment (Last night at 3 am, Coldest moment today, or any time). The panel draws the temperature with the outdoor temperature, the thermostat setting, the heating (`hvac_action`) and the open windows behind it, and lists probable causes ranked by fixed rules (`cold-causes.utils.ts`, rules in its header): window open (stronger when the room cooled while it was open), heating off, setback, heating running but not keeping up, cold outside, no sun, and "no reading" when the sensor had none. It also says how it compares with the same hour on the last six days. Needs the room's temperature sensor; the other inputs improve it (a thermostat in the room, window sensors, an outdoor temperature sensor or a weather entity).

## Overheating layer (`overheating`, analysis)

For today, tomorrow (hourly forecast of the home's weather entity) or the summer design day (21 June, 21 December in the southern hemisphere; default 18 to 31 C, clear sky): the sun path for the real position, shaded by walls, roof overhang and neighbouring buildings (the Sunlight ray test), through every window (glass 80 % of the opening, 3 by 3 sample points, 20 minute sun steps), clear-sky beam (Meinel) and diffuse light, cut by the clouds of the weather, times the glass g value. Today's closed covers cut the sun for the hours still to come. A one-zone model per room (heat capacity by wall mass, loss per m2 of floor, internal gains) gives the hourly indoor temperature and the hours above the limit (26 C); the slider shows the hour, the panel ranks rooms and suggests when to close blinds. Assumptions are in `plan.thermal.overheat` (limit, wall mass, internal gains, loss, glass g, design day) and are rough: one air node per room, no air between rooms, no one opening a window, windows only (no roof or wall gain).

## Plan fields (all optional)

`plan.thermal` (comfort, leak, overheat numbers, clamped by `sanitizeThermal`) and `room.sensors` (`co2`, `light`, `noise` entity ids). Both are kept on load (`withDesign`, `migratePlanState`), never in a guest link, and travel in plan files and the database backup (the plan is stored whole; no table was added). The layer choice (`housey-thermal`) and which layers are on are global settings.

## What the owner has to do

Link sensors to rooms (or put Home Assistant areas on the rooms); link a contact sensor to each window for the leak layer; have an outdoor temperature sensor or a weather entity; for the why view a climate entity in the room helps. Needs the History API of Home Assistant (recorder). Verified against fixtures only; the physical models are not calibrated against a real house.
