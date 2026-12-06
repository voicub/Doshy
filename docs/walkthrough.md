# Walk through your home

A first-person view inside your plan, with the live lights, curtains, people and sun. Start it from the **Walk** tool in the Tools sheet (Explore group), the walking-person button beside a room in the room list, **Walk here** in a room's inspector, the command palette (`Walk through the home`, `Walk in <room>`), or the **Walk** button on a shared guest link.

The camera flies in from the isometric view (instantly with reduced motion) and flies back out when you leave. Leaving puts back everything the walk changed: the isometric camera, Room mode and its focus, the working floor and the manual cut-away. The automatic cut-away is paused while you walk (every wall stands at full height) and comes back on exit.

## Controls

| | Mouse and keyboard | Touch |
|---|---|---|
| Walk | W A S D or the up and down arrows | the stick at the bottom left |
| Look | just move the mouse over the picture, no click needed; pressing a walking key or clicking also captures the mouse so the cursor never reaches the screen edge (Esc lets go) · left and right arrows turn | drag anywhere on the picture |
| Run | hold Shift | push the stick past its ring |
| Jump | Space | the Jump button at the bottom right |
| Use a device | point and click, or press E | tap it |
| Change floor | walk up a staircase · PageUp and PageDown · the floor buttons | the floor buttons |
| Mini-map | M | the map button |
| Leave | Esc (first Esc releases the mouse) or the Exit button | the Exit button |

"How to walk" shows the first time and from the **?** button. The gear holds **My height** (eyes at 120 to 190 cm, default 160) and the **head bob** (very small; off under reduced motion). These are remembered.

## What stops you

Wall thickness, windows, furniture footprints and holes in the floor stop you; you slide along them. Doors, arches and open passages let you through (a door raised above a step does not). Rugs, mats, things on the wall, things hanging from the ceiling and animals do not block; a tree blocks by its trunk. Pace is 1.4 m/s, double when running. On the ground floor you may walk round the house in the garden, 20 m past the building. An upper floor has floor only inside its rooms.

Stairs are ramps: walk into the foot of a staircase (or slide into it along its side) and the floor rises to the next storey (a basement stair goes down); the front steps of a raised house work the same way, and a flat entered from the building's hallway walks out onto its corridor. Steps with a landing at the door are level over the landing and climb over the treads only, so the eye stays at the height of the floor you stand on at the door. A flight of steps up to a door is wider than the door: as you climb the last metre and a half it guides you into the doorway, so a walk up off the middle (or at a slant) never ends against the wall beside the door (`sideLimit` in `src/features/walkthrough/domain/walk-collide.utils.ts`).

## Leaving the building from the hallway

In a flat entered from the "Building hallway" the corridor has two ways out (`src/features/walkthrough/domain/walk-hall.utils.ts`). The stairwell door at one end of the corridor swings open as you come near and leads onto a landing and a short stair down to the street, drawn like the front steps and walked like them; walk back up to return. It stays shut (solid) when the owner sets it to "Locked shut" or a wall or room stands outside it. The lift: walk at its open doors and the picture darkens, the inside of the car is drawn around your head, the car rides, its doors open and you are set down in front of the open doors on the street (or back in the corridor, by the doors at the foot of the facade). Input is locked for the ride (about 3 s; 1 s on Eco and Light; none with reduced motion, you are simply there). An out of order or switched off lift does not run. The mini-map draws the corridor and the room name reads "Building hallway". A door bound to a Home Assistant entity shows its real state but never stops or lets you through (only the Door setting does). The floor buttons put you on another floor as near as possible to where you stand.

A door held shut ("Locked shut") leaves the stair walkable: you climb it up to the door and stop there, and from the corridor you stop at the door. With a wall or room outside the door there is no stair (it is not drawn either) and the door stays shut. In first person the corridor has a ceiling of its own, whatever the home has over it. In the isometric view the doorway is cut through the end wall and nothing of the corridor's wall trim crosses it; the trim stays under the top of the wall when the cut-away lowers it (`src/features/scene3d/domain/hallway-trim.utils.ts`).

## Jumping

Space (or the **Jump** button at the bottom right on a touch screen) jumps. A press is one jump: holding the key does not hop again, and there is no double jump. The numbers live in `src/features/walkthrough/domain/walk-physics.utils.ts` and are meant to be tuned there:

| | |
|---|---|
| Height of a standing jump (`JUMP_PEAK`, the calibration knob; the launch speed follows from it) | 0.5 m |
| Gravity | 9.81 m/s2 |
| Grip in the air (`AIR_CONTROL`): how firmly velocity follows the stick or keys | 30 % of the floor's |
| Late press forgiven after the floor goes away (`COYOTE_S`) | 0.10 s |
| Early press remembered until landing (`BUFFER_S`) | 0.12 s |
| Physics clock (`TICK`), fixed so an arc is the same at 30, 60 or 144 frames a second | 1/240 s |

What a jump may do is what walking may do, and no more:

- Walls, windows, furniture and holes stop a jump exactly as they stop a step; a jump never crosses a wall or leaves the building through its shell. Furniture is not a floor in the walkthrough, so you never land on a sofa, a bed or a counter (that would be a new rule; the jump does not add it). Mats and rugs are floor.
- You land on the floors the walkthrough already has: the ground, a raised floor no higher than the jump reaches (a 40 cm platform, not a 60 cm one: the highest floor is the peak plus a hair), the front steps and stairs (the floor under your feet keeps rising with the step you are over), another storey's floor.
- The ceiling is the storey's wall height (the level's height minus the slab). The head, 12 cm above the eyes, stops the rise there and you fall back; with My height at its tallest a default storey leaves exactly the 0.5 m, a low storey less. A lamp that hangs low is not modelled. Over a staircase between storeys there is no ceiling.
- Not while a lift ride holds the controls (`walkInput.locked`).
- The eye follows the jump at once; on landing it dips a little (at most 5 cm, eased away). The dip and the head bob are off under reduced motion; the jump itself still happens. Eco and Light need nothing extra: a jump is a state change and frames are asked for only while it lasts.
- No sound: the walkthrough has none. No gamepad: it does not read one.

## Devices

The crosshair names the device it is on (any piece, linked or not). A click or E does what a tap does in the isometric view, through the same store action or card event: a light or switch toggles, a window curtain with a cover opens its curtain card, a camera, a washer, a sensor or anything else linked opens its device card. A guest page shows the name only and cannot write. The walkthrough handles every press itself, checked against the walls first: a device behind a wall cannot be reached, and nothing farther than 3.5 m from the crosshair (9 m for the mouse pointer or a finger).

## Cost per tier

First person always draws on demand (nothing is drawn while nothing moves, apart from what moves by itself: rain, people). Eco draws a little coarser (0.85 pixel ratio) with a shorter far plane (32 m instead of 60), no floating labels and no post stack. Balanced and up keep sun shadows; the depth-of-field blur is switched off in first person. God rays use the library's own perspective camera (`src/features/daylight/presentation/godrays-patch.utils.ts` patches only the volume).

## What was checked

In a headless Chromium (software graphics) against a copy of a real one-storey flat in a throwaway database, with every write to Home Assistant intercepted:

- Real key holds (W A S D, arrows) from the Hall: through the Office door and the Bathroom door, along the Hall wall into the Living room (sliding along the wall), stopped by the Office window wall and by the Hall wall. The room name and the map arrow follow.
- E on a light (a ceiling pendant): the toggle request for that one entity was sent and captured, nothing else. E on a sensor opens its device card; Esc closes the card and keeps walking.
- Touch at 800x480 (touch events through the browser's touchscreen, the touch layout forced on because headless Chromium reports a fine pointer): the stick walks through a door, a drag on the right looks around, a tap names a device; the buttons are 44 px; the stick, map and buttons do not overlap.
- A guest link (created in the throwaway database): the Walk button works, E and the drag show the name of a device and nothing else, no request is made to Home Assistant, no card opens.
- Leaving restores the isometric view, the HUD and the Auto cut-away.
- Idle: in rain the scene is never fully idle, in the isometric view or walking (about 6 frames a second at Balanced and Eco). Without weather it should be quiet; that was not measured.
- A copy of a raised flat entered from the building hallway (corridor, stairwell door, six steps down to the street): real key holds out through the door, down the stair, a turn about, and back up into the corridor at a walk, at a sprint and with Space hopping on the way, and a climb 0.5 m off the middle of the stair (it used to stop at the wall beside the door at the eye height of 2.54 m and stay there; it now glides into the doorway). The eye height read 1.66 m on the street and 2.66 m on the corridor floor, level over the landing. The door was looked at from the isometric view (walls up and cut away), from the corridor, the landing and the street; the lift doors too.

Not checked: stairs between two storeys (only the node tests; no two-storey plan was tried in the browser), Room mode and the working floor being restored by a walk started from them, a walk started from the plan editor, the Detailed tier with god rays inside, a real pointer lock, a real phone, 390x844, a Raspberry Pi.

## Limits (honest list)

- Turning staircases (L, U, winder, spiral) are climbed in a straight line over their footprint, so the eye does not follow the treads exactly.
- Doors do not swing; you pass through. Floating device labels are hidden; there are no device dots.
- A home with no roof (an apartment) gets a flat ceiling slab per indoor room; a home with a roof uses its roof as the ceiling. The building's shared corridor outside the front door has its own ceiling slab either way.
- Starting a walk from the plan editor switches to the live view and starts without the flight in (the isometric camera does not exist yet).
- The first fraction of a second of the flight in can draw a dark frame (seen in the headless browser at Balanced; cause not found). On a slow computer the flight is cut short rather than slowed: the walker's clock follows real time.
- Looking with the mouse alone (no click) was exercised in the headless browser only through synthetic moves; real mouse capture (pointer lock) was reviewed by reading only. A key press or click requests the lock; while a card or dialog is open the mouse is left alone (no turning, no capture); after Esc lets go of the mouse only a click captures it again; where the browser refuses the lock, moving the mouse still turns the head, but the cursor can reach the screen edge.
- Not tested on a Raspberry Pi.

Code, in `src/features/walkthrough/`: `domain/` (`walk-collide.utils.ts` collision, `walk-move.utils.ts`, `walk-physics.utils.ts` the fixed-tick body and jump, `walk-map.utils.ts`, `walk-start.utils.ts`, `walk-input.utils.ts` the plain mutable input the frame reads), `application/` (`walk.store.ts` the phases and the remembered settings, `walk-commands.utils.ts` the palette rows), `presentation/` (`walk-rig.tsx` the camera and the frame loop, `walk-events.utils.ts` the mouse, touch and keys, `walk-pick.utils.ts` what a tap reaches, `walk-camera.utils.ts`, `walk-ceiling.tsx`, and the HUD: `walk-hud.tsx`, `walk-help.tsx`, `walk-joystick.tsx`, `walk-jump-button.tsx`, `walk-mini-map.tsx`, `walk-button.tsx`). Tests: `test/features/walkthrough/`.
