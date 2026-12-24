# Curtains

A window curtain has two layers, and each one opens and closes by its own Home Assistant entity:

- **Curtain (sheer)**: the light, see-through net (voile). Linked entity: the piece's normal link (`item.entity`).
- **Sun-blocking curtain**: the heavy velvet or blackout cloth. Linked entity: `params.blackoutEntity`.

Pieces with one layer (a plain curtain, the sheer or blackout curtains in Decor) show one group. `lv_sheer_curtain_door`, `of_curtain_grey_sheer`, `of_curtain_dark` and `kt_patio_door_sheer` have both.

## Link both layers

1. In Link mode select the curtain. The inspector shows **Curtain (sheer)** and **Sun-blocking curtain**, each with its own **Cover or sensor** picker.
2. Pick a `cover.*` for each (or any sensor, switch or the sun: the layer then follows it). Each layer has its own **Reverse** and **Open at or above** setting and a live "Now: open / closed / 60% open".
3. A layer with no reading, or no link, keeps the look the piece was modelled with. Nothing changes for curtains you do not link.

In the 3D view each layer moves by itself: the heavy panels draw across in front, the net gathers toward the side it is nearest to. The rod, rings and tie-backs never move.

## Control it from Link mode and Live mode

- **Room device list**: a linked curtain lists one row per layer, "<name> (sheer)" and "<name> (sun-blocking)", each with its open/closed switch and its state ("Open", "Closed", "60% open").
- **Tap the curtain** in Live mode (a cover must be linked to either layer): a small Curtain card opens with **Open / Stop / Close** per layer and, when the cover reports a position, a position slider. Only your taps send commands. If Home Assistant refuses one, the card goes back to what it was and says so in plain words. Without a linked cover a tap does what it did before (nothing, or a toggle for a switch).
- The card also has **Close at dawn** for the sun-blocking layer and the last automatic action ("Closed automatically at 05:12"). See the next section.

Saved plans keep loading: all the settings are optional entries in the piece's `params` (`curtainInvert`, `curtainAbove`, `blackoutEntity`, `blackoutInvert`, `blackoutAbove`, `blackoutDawn`, `blackoutOpenAt`).

## Automatic dawn rule

A window curtain has a **sheer** layer (the light net) and a **sun-blocking** layer (the heavy velvet). The sun-blocking layer can close by itself at dawn, even when no browser is open: the dashboard *server* does it. The loop is `CurtainAutomationService` (`src/features/appliances/data/curtain-automation.service.ts`), a server service resolved from the container (`APPLIANCES_TYPES.CurtainAutomationService`, bound in `src/features/appliances/domain/appliances.server.module.ts`) and started from `src/instrumentation.ts`. It reads the home plan through the plans repositories, remembers what it did in the settings table (`curtain-automation.sqlite.repository.ts`) and talks to Home Assistant only through `curtain-home.gateway.ts`, whose `command` accepts just `close` or `open` and sends `cover.close_cover` / `cover.open_cover` through the validated allowlist. Pure decisions live in `src/features/appliances/domain/curtain-auto.utils.ts` (what to do) and `curtain-automation.utils.ts` / `curtain-automation.model.ts` (which curtains, the stored row, the status). `GET /api/automation/curtains` is a thin route over `CurtainAutomationUseCase`; the browser reads it through `CurtainAutomationHttpRepository` and the `useCurtainAutomationStatus` hook (curtain card and inspector). The tests (`test/features/appliances/domain/curtain-auto.utils.test.ts`, `test/features/appliances/data/curtain-automation.*.test.ts`) use a fake Home Assistant and a fake clock, never the real one.

### How it works

- **Set it up**: select the curtain, link its sun-blocking layer to a Home Assistant `cover.*` entity. **Close it at dawn** is then on; **Open it again at** is optional (`HH:MM`, the server's local time). The rule only reads the **home plan** (the one marked as the home plan in the plan list): curtains in other plans are not driven, so a copy of your plan never commands the same covers twice.
- **Dawn** = civil dawn: the sun is rising and its elevation crosses -6 degrees (about 30 minutes before sunrise), read from `sun.sun`. If `sun.sun` has no elevation, the change from `below_horizon` to `above_horizon` (sunrise) is used.
- **Once a day**: each curtain is closed at most once per local calendar day (daylight-saving days included). It only acts when it *sees* the crossing, or when it looks for the first time in a while (a restart, an outage) and the sun is rising between -6 and +2 degrees and nothing has happened that day. A restart in mid-morning never re-closes a curtain you opened on purpose, and the rule never fights a manual open afterwards.
- **Open it again at**: only when the rule itself closed the curtain that day and that time is later than the closing. A curtain you closed by hand, or that was already closed at dawn, is never opened by the rule.
- It looks every minute (one read of `/api/states`). When Home Assistant is unreachable it backs off (1, 2, 4, 8, 15 minutes). A cover that is `unavailable` or `unknown` is left alone and tried again for 45 minutes after dawn; a call Home Assistant refuses is tried 3 times that day, then left.
- **What it remembers** (settings table, key `curtain-automation`, a few hundred bytes): per curtain, the day dawn was settled, when it closed it, and the last action shown in the inspector ("Closed automatically today at 05:12"). It writes this before it calls Home Assistant, so a database problem can never make an action repeat.

### What it never does

- Touch any entity other than the sun-blocking layer's own cover. It never touches the sheer layer or anything else.
- Call any service except `cover.close_cover` and `cover.open_cover`. Both go through the same validated allowlist as the buttons (`src/core/services/home-assistant/ha-service-call.utils.ts`, `src/core/services/home-assistant/ha-call.utils.ts`).
- Use the *Reverse* switch of the layer: it only changes how the 3D curtain is drawn. "Close" means what Home Assistant calls closed.
- Act without `HA_URL` / `HA_TOKEN`, with the rule switched off, or on a plan with no such curtains (then it does not even ask Home Assistant).

### Turning it off

- One curtain: switch **Close it at dawn** off in the inspector (undoable like any change).
- Everything: set `HOUSEY_AUTOMATION=off` in `.env.local` and restart the server.

### After installing or changing the setup

`src/instrumentation.ts` is read once when the server starts: **restart `npm run dev` / `npm start`** after updating, and after changing `.env.local`. Until then the inspector says "The automatic part starts when the dashboard server is restarted." Changes to curtains in the plan are picked up within a minute, no restart needed. In development the server log shows `curtain automation: running ...` once at start and one line per action or problem (no tokens in it).

### Privacy

The server only talks to your own Home Assistant (`HA_URL`). Nothing is sent anywhere else, and the token never reaches the browser.

### Your server's clock

"Local time" and "today" are the dashboard server's own clock and time zone (`TZ`). Set `TZ` if the server runs in a container with another zone.

### API

`GET /api/automation/curtains` (same-origin) returns `{ items: { [itemId]: { at, action: "close" | "open" | "skip", why } }, running, off, haConfigured }`. `running` is false until the server has been started with the rule installed.

## Real model curtains

A curtain can be a 3D model from Sketchfab (or any `.glb` you import). It opens and closes from its cover, hangs from a rod line, sways in a draught and drapes over what stands in front of it. The catalogue curtains above are not touched: a model curtain is an extra piece in My pieces, and the original stays in the catalogue.

### Replace a curtain by a model

1. Select the curtain you want to replace (in the 3D view or the plan), in Furniture mode.
2. In the inspector press **Use a real model for this curtain**. The finder opens on the **Curtains and drapes** filter (the Sketchfab category Furniture and home, the word "curtain", up to 100k triangles; the usual licence, size and "standard PBR" options stay). Pick a model: it is downloaded, optimised and counted in the model budget like any model (docs/models.md).
3. The placed curtain becomes the model in **one undo step**: same wall, position, turn, level, height off the floor, linked entities and settings (`curtainInvert`, `curtainAbove`, `blackoutEntity`, `blackoutDawn` ...). The model is fitted to the old piece's **width and height** (the opening), not to its tightest side, and never made deeper than the old piece; the back of the piece stays on the wall. Resize it afterwards with the usual width and height fields. Undo gives the catalogue curtain back.
4. Under **Link** (or the curtain options of the inspector) choose its **role**, **Gathers toward** and **Hangs from** (below), and link its cover.

A model curtain is a wall piece like the catalogue ones: it is placed on a wall, hides with the wall in Cut-away, is picked by tap or click, appears in Link mode and in the Live mode Curtain card, and the first person walkthrough collides with its footprint (never with the moving cloth).

You can also import a model yourself (My pieces, Import a model) and tick **This is a curtain**: choose its role and where it gathers, and the piece is made a wall piece that remembers them (`CustomPiece.cloth`). Place it on a wall from My pieces.

### Role: which cover drives it

A model has one cloth layer, so it follows one entity:

| Role | Follows | Settings used | Dawn rule |
|---|---|---|---|
| Sheer | the piece's own link (`item.entity`) | `curtainInvert`, `curtainAbove` | no |
| Sun-blocking | `params.blackoutEntity` | `blackoutInvert`, `blackoutAbove` | yes, for a `cover.*` (the server reads `params.curtainRole = "blackout"`, which is stored whenever the role is sun-blocking, because it has no catalogue to look the piece up in) |
| Plain drape | the piece's own link | `curtainInvert`, `curtainAbove` | no |

The openness is the same 0 to 100 % as for the catalogue curtains (`curtainOpenness`): a cover's position, the sun, a switch, a percentage or a number with a threshold, reversed by **Reverse**. A curtain with no reading keeps the model as imported (drawn across, 0 % open).

### Open and close: the gather

An imported mesh has no panels, so the cloth is **gathered**: the model's vertices follow a coarse grid of cloth particles whose rod line (the top row) is pulled toward the side or sides it gathers to, and the width shrinks by 78 % at fully open (a fifth of its width). As it gathers, folds stand out of the plane toward the room (fold count from the width, about one per 25 cm; the depth keeps the cloth's length, up to 12 cm), fading toward the hem. The rod never moves.

- **Gathers toward**: Automatic, Left, Right, Both sides, Centre. Automatic reads the mesh: a gap in the middle with cloth on both sides is a pair of panels (both); otherwise the cloth goes toward the edge its weight is nearest to; a centred single sheet goes left. Both sides binds every vertex to its own half, so a pair never stretches across the gap; on a single continuous sheet it leaves a stretched seam in the middle, so use Left, Right or Centre there.
- **Hangs from** (`params.clothHang`, metres above the base, empty = the top edge of the model): every row of the cloth at or above this height is pinned to the rod.
- Eco and Light, and **reduced motion**, draw the same gather with no swaying and no easing (the cloth jumps to the new pose).
- No extra draw calls, no texture uploads and no React render per frame: the solver writes the position and normal buffers of the placed copy only (a private buffer per placed copy, shared index, uv and material with the template and every other copy).

### Physics

A real cloth simulation (`src/features/models/domain/cloth-sim.utils.ts`), not a wobble: position based dynamics (Verlet) on a grid of `nx` by `ny` particles (13 by 24 at Balanced).

- **Constraints**: stretch (distance) links along and down the cloth, a soft bend link (every second particle), a soft shear link and extra top-to-bottom passes down each column so a long curtain does not stretch under its weight. The rest lengths come from the gathered pose, so the cloth keeps its length while its width follows the rod. Gravity, air drag, **pins** along the rod line, and a weak pull of each column toward its place on the rod (the rings) so a gather runs down the cloth in about a second.
- **Opening and closing**: the pins move to the new pose and the rest of the cloth lags and swings behind them.
- **Colliders**: the floor (the piece's base), the plane of the wall behind it, and up to four boxes: the pieces within 1.5 m in front of the curtain (a radiator, a sofa arm, a desk) that are at least 15 cm tall and not wall pieces. A particle is pushed out of a box by the smallest way out, so the cloth drapes over a radiator instead of through it. The boxes are the pieces' footprints (yaw only).
- **Air** (`cloth-wind.utils.ts`, `cloth-env.utils.ts`): an open window or door beside it (its contact sensor reads on or open; within 2.5 m, a draught into the room), a running fan in the same room (`Room.fans` and fan pieces; at the fan's own position, or the room's centre for a fan with no piece; within 4 m, speed from the fan's percentage), the **outdoor wind** from the sky (`live.wind`, direction and gusts, in Beaufort terms; only while a window or door beside it is open) and a gentle idle breath (a faint push every 18 to 45 seconds, per curtain). Sources add up and the speed is capped at 4 m/s. The air pushes the cloth along its normal, with gusts that differ across the width. A sun-blocking cloth is moved less (40 %) than a plain drape (70 %) or a net (100 %).
- **Tap**: in Live mode a tap gives the cloth a small nudge in addition to what the tap did before (opening the Curtain card): nothing blocks the card.
- **Sleep**: when no particle moves faster than 6 cm/s for one second the cloth sleeps and costs nothing (no steps, no frames asked for). A change of cover, window, fan, wind, a tap or a breath wakes it.

### Budget by tier

`knobs().cloth` (src/core/lib/quality.store.ts):

| Tier | Curtains awake at once | Grid | Substeps | Steps a second |
|---|---|---|---|---|
| Eco, Light | 0 (static: the gather only) | 9 by 17 | 1 | 30 |
| Balanced | 2 | 13 by 24 | 2 | 30 |
| Detailed | 4 | 15 by 28 | 2 | 45 |
| Ultra | 8 | 17 by 32 | 3 | 60 |

A curtain only simulates while it is shown (not sunk away in Room mode or cut with its wall), on screen, within 12 m of the view (for the orthographic camera: of the line the camera looks along) and at least 80 px tall; of those, the nearest few (`chooseAwake`) take the tier's places. Fixed timestep (never more than two steps a frame: a slow frame drops simulated time), typed arrays reused, no allocation per frame, no worker. The measured cost is in docs/performance-runtime.md.

### Data

Everything is optional, saved plans keep loading and no mesh data is ever stored in the plan:

- `Item.params.curtainRole` (`sheer`, `blackout`, `plain`), `params.curtainGather` (`auto`, `left`, `right`, `both`, `centre`), `params.clothHang` (m): overrides of what the piece says; a value equal to the piece's own is removed. Cleaned on load by `clothOf` (`src/features/models/domain/cloth.model.ts`): a bad value is ignored.
- `CustomPiece.cloth?: { role, gather, hangFromTop }` (`cleanCloth`), kept in packs and exported plans; `Def.cloth` for the catalogue entry. Only a model piece can have it.
- The binding of the vertices to the grid (a cell and two fractions per vertex) is **computed when the curtain first shows** (a few milliseconds for a 6k vertex curtain) and not stored: it depends on the tier's grid and on the piece's size, so storing it would only go stale.

### Limits

- Skinned and morphing meshes (a rigged curtain) are left as imported; a mesh over 120k vertices is not moved.
- One curtain does not collide with another, with the person, or with the ceiling; there is no self-collision (a heavily gathered curtain can pass through its own folds). The folds of a gathered curtain are drawn per vertex on top of the grid, so they do not collide with anything.
- The model's own folds move with the cloth but are not compressed with it: a curtain whose mesh already has deep folds shows them closer together when gathered.
- Eco and Light never sway; on a computer without a GPU (software drawing) use Eco.
- The catalogue (procedural) curtains could reuse the solver: their panels are boxes carried by the same rod pins (`Drape`), so a grid bound to each panel's top and bottom would do. They keep their rigid sway: that is out of scope here.
