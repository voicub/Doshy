# Standing desks (height adjustable)

Sit-stand desks whose desktop moves between a lowest and a highest height, with telescoping legs, things on the desk riding along, and an optional link to a real desk in Home Assistant. Code: `src/features/standing-desk`; the kinds are in `src/features/catalog/domain/catalog-standing-desks.utils.ts` (`sd_*` ids, Office category, search words: standing desk, sit-stand, height adjustable, electric desk, bekant, idasen, uppspel).

## Kinds

14 kinds from one builder (`catalog-standing-desks-kit.utils.ts`): generic one motor 120 x 60 and 140 x 70 (two stage legs, 0.65 to 1.20 m), generic two motor 160 x 80 and 180 x 80 (three stage legs, 0.62 to 1.28 m), generic L shaped 160 x 120 (return on the right or left), BEKANT style 120 x 80, 160 x 80 and corner 160 x 110 (0.65 to 1.25 m), IDASEN style 160 x 80 (0.62 to 1.27 m), UPPSPEL style 140 x 80 and 180 x 80 (0.72 to 1.20 m). Makers' ranges are the ones they print; the shapes are only modelled on them. Each has outer, middle and inner leg tubes, brackets, motors (one in the crossbar or one per leg), crossbar, rails, cable tray and a keypad under the front edge with a display and up and down keys. Existing desks, and the older static "Standing desk, adjustable 140 x 70", are untouched.

`Def.lift` is the range (and where the keypad is), the parts are drawn with the desktop at the lowest height and `Part.rise` (0 to 1) says how much of the travel a part follows: 1 the desktop, rails and inner tube, 0.5 the middle tube of a three stage leg, none the outer tube and feet. Tests check that no tube leaves the one below it or sinks into the floor at any height.

## Height

- `item.params.height` (m, kept inside the range, to the millimetre; none = the Sitting preset 0.72 m) and `mem1` to `mem4` (memory slots; slot 1 is Sitting and slot 2 Standing 1.10 m until stored over). Constants `DESK_SIT`, `DESK_STAND` in `desk-height.utils.ts`.
- Inspector "Height": number, slider (one drag is one undo step), Sitting, Standing, four memories with "Save here". The Live view tip (hover, or tap on a touch screen) shows the height with Sit and Stand; the keypad arrows (hold to run, tap for 3 cm, double click: up goes to memory 2, down to memory 1) are invisible buttons larger than the drawn keys. Keypad and tip only act in the Live view.
- Changing the height is one plan change (`setDeskHeightIn`): the desk and everything riding it move together, one undo step.

## Things on the desk

A piece rides a desk when its centre is over the desk's footprint and its elevation is the desk's top (the perch rule of `perch.utils.ts`, which now uses the desk's height); what stands on a piece that rides rides too. Chairs and anything not at the top height stay. Their `elev` is stored with the new height. While the desk moves the pieces follow by a transform on their group (`desk-ride.tsx`). Limit: an L shaped desk counts as its whole rectangle, so a piece set down in the empty corner at the desk's height still rides.

## Animation

Calibration knob `DESK_SPEED` 0.2 m/s (a real desk does about 0.03 to 0.04, too slow to watch; a stroke takes about 3.5 s), `DESK_ACCEL` 0.5 m/s^2 for the ease in and out (`desk-motion.utils.ts`, fixed 1/120 s steps, stops exactly on the target). Only transforms move; the meshes are reused. Eco and Light (no ambient life) and prefers-reduced-motion jump to the height at once; the height still changes. While moving the view keeps drawing (`keepAlive`).

## Home Assistant

Link the desk in the Home Assistant mode to a `cover` (position 0 to 100 over the desk's range), a `number` or `input_number` (a height in m, cm, mm, inches, or % over the range; no unit: up to 3 is metres, up to 300 centimetres, else millimetres) or a `sensor` (same readings, read only). The 3D desk follows the entity live at the real speed `REAL_DESK_SPEED` 0.04 m/s and its chip shows the real height and the entity's name. A cover or number is moved by the inspector, the tip and the keypad through the same guarded device action service as every other control (`cover.set_cover_position`, `number.set_value`, `input_number.set_value`; the last two are new in the server allowlist `ha-service-call.utils.ts`, kept inside the entity's own min and max). After a command the commanded height is believed for up to 25 s or until the entity gets there. Clicking a desk never toggles a linked cover. Controls are off in a replay and on the guest page.

## Verified and not verified

Unit tests (`test/features/standing-desk`, `test/features/catalog/domain/catalog-standing-desks.utils.test.ts`, the service allowlist test) and a headless Chrome run (Balanced tier, software GL): sit to stand with a monitor, lamp and book riding, Eco jump, inspector controls and undo, a fake cover (`/api/ha/states` answered by the test, `/api/ha/service` blocked) followed at about 3 cm/s, the Sit button producing the blocked service call. Not run: real touch devices, a real Home Assistant, frame rates on a Raspberry Pi, the keypad hold in a browser.
