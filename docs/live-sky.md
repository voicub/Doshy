# Live sky: the sky outside, in your 3D home

The 3D view shows the sun, the moon, the clouds, the rain, the fog and the wind that are really outside right now. Nothing to set up if Home Assistant has a weather entity: the sky follows reality on its own, and you can take over any part of it at any time.

## What follows what

| What you see | Where it comes from |
|---|---|
| Sun position and daylight | Home Assistant's `sun.sun`. Without it, worked out from your home's position (`zone.home`), else from Bucharest. |
| Moon phase | A moon sensor in Home Assistant (`sensor.moon_phase`, `sensor.moon` or a `moon.*` entity) when you have one, else worked out from the date. |
| Rain, snow, fog, storm, clouds | The weather entity's condition (`rainy`, `snowy`, `fog`, `lightning-rainy` ...), refined by its numbers (below). |
| Wind | The weather entity's wind, else a weather station's wind sensors. |

The numbers a weather entity can add (all optional, whatever it reports is used):

- **Cloud coverage** (`cloud_coverage`, 0 to 100 %) sets how cloudy it is, and wins over the condition's own guess.
- **Precipitation** (`precipitation` in mm or inches per hour) makes rain and snow lighter or heavier. A reading of 0 keeps the condition's own strength.
- **Visibility** (`visibility`) makes fog thicker the shorter it is.
- **Wind speed** is converted from the unit the entity uses (km/h, m/s, mph, knots, ft/s). With no unit it counts as km/h. **Gust speed** (`wind_gust_speed`) makes the gusts stronger when it is well above the average wind.
- **Temperature** (°C or °F) decides at the edges: rain below freezing falls as snow, and "snowy-rainy" in mild air falls as rain.

## The moon at night

Night light follows the moon: a full moon gives a clearly brighter, bluer night, a new moon a darker one. It never goes fully black. The Live sky bar shows the phase (for example "Growing crescent") next to the sun's height after dusk.

## The Real sky switch

The **Real sky** button in the top bar (on a phone or the 7" screen: the first row of the Sky menu) turns on everything at once: time of day AUTO, weather AUTO, wind AUTO. A small **Live** tag appears; hover or tap the button to read where each part comes from.

Switch it off and your own choices come back. If you had picked things by hand before (for example "night" and "snow"), those return. If you had not, the sky freezes as it is right now so nothing jumps. The AUTO chips still work on their own: for example, you can keep the real weather but pin the time to dusk.

## Picking the weather entity

Auto picks the entity named like your home (`weather.home`, `weather.forecast_home`), otherwise the first one in alphabetical order. With two or more weather entities, the weather menu lists them under **Weather from**: pick one to follow it. If it later disappears from Home Assistant, the sky goes back to automatic by itself.

## What it costs

| Tier | Clouds, rain, snow, fog, wind, moonlight | Lightning |
|---|---|---|
| Eco, Light | Yes (rain and snow use fewer drops, trees stand still) | No flashes, no extra drawing. A storm is still dark and grey. |
| Balanced, Detailed, Ultra | Yes | Rare, soft flashes (every 15 to 45 seconds in a fierce storm, softer with reduced motion) |

The sky only recalculates when something it reads changes (the sun, the weather entity, the wind, the moon, or a setting), not on every refresh from Home Assistant. Changes glide in over a second or two. Nothing redraws while the sky is calm.

## Sky backdrop

In the Live (garden) 3D view and in the walkthrough the sky behind the house is drawn from the same sky, so you can see it follow the day (the Studio environment keeps its dark photo-studio backdrop, the 2D plan and the embed's Studio view are unchanged):

| Sky | What you see |
|---|---|
| Day | A blue gradient: deeper blue overhead, pale haze toward the horizon, a sun disc and halo on the side the sun really is (relative to the plan's compass bearing and the way the camera faces). |
| Golden hour, sunset, dawn | A warm band along the horizon, strongest on the sun's side, banding into violet and deep blue overhead. |
| Twilight | Civil, nautical and astronomical twilight each get darker and bluer; stars come out as the sun sinks. |
| Night | A deep navy gradient with stars, and a glow around the moon when it is up and bright. |
| Overcast | Flat grey-blue with a soft mass of clouds that drifts slowly with the wind. |
| Rain, storm | Dark slate. |
| Snow | Bright and milky. |
| Fog | The fog's own colour all over. |

The light theme lifts the night a little (a lighter navy) so it never reads as a black hole behind light panels. A real sky you picked in Poly Haven as the Studio background is never covered.

**What it costs**

| Tier | Sky |
|---|---|
| Eco | A plain gradient that follows the sun and the weather: one cheap full-screen shader pass, no glows, no stars, no clouds. |
| Light | Also the horizon band, the sun and moon glows and a few hundred static stars. |
| Balanced, Detailed, Ultra | Also clouds (and their slow drift, off with reduced motion). The stars are the real night sky ([night-sky.md](night-sky.md)), so there is only one set of stars. |

Nothing here asks for frames: the sky is written in the frame loop when a frame is drawn anyway, and it only requests frames while the sun is still gliding to a new position. Between frames, and on a calm Eco screen, it costs nothing.

**Where you see it.** The sky shows wherever the ground does not: when you tilt the camera down to the horizon, zoom out, or walk outside. At the default zoom the lawn fills the whole isometric picture, so there is no sky to see. The lawn melts into a haze ring that has the sky's own horizon colour, and the isometric camera puts the horizon where the ground ends on screen (so the sky starts exactly where the ground stops, whatever the zoom or angle). In the walkthrough the last stretch before the far plane (60 m, 32 m on Eco) fades into the same haze.

**How it works** (for contributors): `src/features/sky/domain/sky-gradient.utils.ts` is the pure part (colours, glows, star and cloud strength from the sun's height, daylight, weather, moon and theme; also the inverse of the ACES tone map, because the renderer's tone mapping turns a saturated blue pale and the sky is drawn to look as authored) with `src/features/sky/domain/sky-noise.utils.ts` (tileable cloud noise); `src/features/sky/presentation/sky-backdrop.tsx` is a view-direction shader on a full-screen triangle at the far plane, plus the haze ring; `SkyDriver` makes the fog, the clear colour and the far-world fade (`live.skyHorizon`, `live.skyShown`) take the sky's horizon colour. Quality knob: `skyBackdrop` (0, 1, 2) in `src/core/lib/quality.store.ts`. The isometric camera has no horizon, so the sky is drawn as if the camera looked at it from the side it faces (the same convention as the night sky) with its height spread out, because the strip of sky above the ground is thin.

**Code map (feature `sky`, see docs/architecture.md).** `domain/`: `sky.utils.ts` (`SkyState`, `skyFromInputs`, `sunPosition`, the pure sky), `sky-settings.model.ts` (the stored choices and their validation), `sky-live.runtime.ts` (`live`, the per-frame sky the scene reads), the night sky maths. `application/`: `use-sky.ts` (`useSky`), `sky-settings.store.ts` (`useSkySettings`, kept in the database with the plan), `sky-controls.utils.ts` (the Real sky switch, time and weather cycling). `presentation/`: `sky-driver.tsx`, `sky-backdrop.tsx`, `night-sky.tsx`, `sky-env.tsx`, `real-sky.tsx`, `compact-sky.tsx`, `sky-chart.tsx`.

## Limits

- The moon is placed opposite the sun at a fixed height; only its light changes with the phase.
- The computed moon is the average cycle, within about half a day of the real phase.
- The phase glyph shows the northern-hemisphere view.
- Rain and snow can only be as precise as your weather entity: most integrations report condition and cloud coverage but no rainfall rate.
