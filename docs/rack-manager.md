# Rack Manager

Open a rack in the 3D view, see what is mounted in it, place equipment by U and link every device to Home Assistant. Code: `src/features/racks` (domain, application, presentation); the kinds are in `src/features/catalog/domain/catalog-racks*.utils.ts` and `catalog-rack-gear*.utils.ts` (category Rack, Home tech group).

## Kinds

- **Racks** `rk_*` (22): cabinets with a perforated front and rear door and side panels (42U 600x1000, 800x1000, 600x800, 800x800; 27U, 24U, 12U), open 4 post and 2 post frames (42U, 24U, 12U), wall enclosures with a swing out glass front (6U, 9U, 12U) and 10 inch mini racks (6U, 9U). True geometry: 44.45 mm per U, 482.6 mm rail opening, `h = base + U * 0.04445 + top`. `Def.rack` (`RackSpec` in `rack.model.ts`) holds U, width, frame, base, top, mounting depth, front rail plane and the doors.
- **Equipment** `rg_*` (46): servers 1U to 4U (short and deep), router or firewall, switches 8 to 48 port (PoE variants), patch panels, cable managers, blanking panels, shelves, UPS 2U and 3U, PDUs (1U, vertical 0U, 10 inch), NAS 2U and 4U, KVM, fan panel, fiber tray, Pi trays (19 and 10 inch), AP and coordinator tray, mini PC, the generic `rg_unknown_1u`. `Def.gear` (`GearSpec`): role, height in U, row width (`'19'`, `'10'`, `'half'`), declared watts, ports, PoE budget, drives, UPS watt hours, weight. `Def.h = u * U - 0.8 mm`. Maker names are search tags only.
- Ids and sizes never change (golden test untouched).

## Model

- `Item.mount = { rack, u, face?, slot? }` (u = lowest U, 1 = bottom; 0 = vertical PDU; `slot` picks the half of a half width row or the side of a 0U strip). `Item.entity` is the primary link, `Item.entities` up to 12 extras, `Item.gear = { label, notes, serial, asset }` (bounded text), `Item.rack = { door, rearDoor, alertMin, light }` (door contact entities, minutes before Twin health complains, the LED strip `{ entity, style, color }`).
- A mounted item is a normal plan item. Its x, y, rot, elev, level and size are DERIVED from its rack by `syncMounts` (`rack-layout.utils.ts`), which runs inside every `commitPlan`: moving, turning, lifting or duplicating a rack carries the equipment; a piece whose rack is gone stays where it stood as a plain item. Racks are rigid (their size is the kind's).
- `rack-fit.utils.ts` checks fit in U space (overlap, range, width, depth, half rows, vertical strips, front and rear sharing a U only when both depths fit), first free slot, free gaps, compaction. `rack-ops.utils.ts` has the pure plan edits (`addGear`, `moveGear`, `nudgeGear`, `unmountGear`, `deleteRack`, `duplicateRack`, `compactRack`, `addManyGear`); apply with `editPlan` for ONE undo step.
- `withRacks` (in `withDesign`) sanitises every field on load, from a file or from the server and drops mounts that no longer fit. Guest links keep only the front label: no extra entities, door contacts, light entity, notes, serial or asset tag (the strip's style and colour stay, see Rack lighting).
- Deleting a rack that holds equipment asks: Unmount all (equipment stays on the floor in front) or Delete all. Duplicating a rack copies its equipment without entity links, door contacts, serial or asset tags.

## Open a rack and fill it

- Open: tap a rack in Live, the palette row `Open rack <name>`, the Tools tile `Racks`, or the rack inspector. The door swings open (a view action), the camera eases to the front (rear with Rear view), walls between the camera and the rack are lowered, tall pieces near it sink away.
- The Rack panel (lazy, side panel on desktop, sheet on compact screens): capacity line (`23 of 42U used, 410 W, 31 C max`, estimated figures marked), door state, a front elevation (SVG, U ruler both sides, status LED and up to three readouts per device, dashed free slots with `+`), rear view, search across racks, rack switcher.
- Move: drag with snap and live validity, arrow keys (1 U), Delete removes (undo), or select then Move up, Move down, Move to U, Flip, Unmount, Close gaps. A refusal says why. Add equipment: the picker is filtered to what fits the clicked gap. Locate blinks the device LED in 3D for a few seconds.
- Inspector sections for a device (label, primary entity, extra entities with their role, notes, serial, asset) and for a rack (name, door contacts, alert minutes, duplicate, delete).

## Home Assistant links

- Primary entity: `device_tracker`, `binary_sensor` (connectivity or running) or `switch`. A `switch` is only switched through the guarded device action path; replay and guest pages are read only.
- Extras by role (`rack-role-words.constants.ts`): power, temperature, CPU, memory, disk, uptime, port, PoE, fan, battery, runtime, load, traffic.
- LEDs: power follows the primary state (on green, off grey, problem amber or red, unknown dim), link LEDs follow on, drive LEDs on, UPS bars follow battery percent, activity LED blinks in proportion to a linked traffic or CPU sensor at Balanced and above (static at Eco, Light and reduced motion). Fans (`spin`) turn only when a fan, RPM or power entity says so.
- Recipes: UniFi: `device_tracker.<device>` primary, `sensor.<device>_power`, `_temperature`, `_cpu_utilization`; TrueNAS: tracker plus CPU, memory, power, pool free space; NUT UPS: `sensor.ups_status` primary, `ups_battery_charge`, `ups_load`, `ups_battery_runtime`, `ups_power`; Proxmox: `binary_sensor.pve_status`, `sensor.pve_cpu_used`; PDU: `sensor.<pdu>_power`; ESPHome fan controller: `sensor.<name>_fan_speed`.

## Door contact

A rack door (front, rear) can be linked to a contact sensor (any open or closed entity). Sensor on = door open, animated transform only (instant on Eco and reduced motion); off = closed; unavailable = closed with a grey lock glyph. Opening the rack in the UI is a view preview: the chip says `Door open (view)` or `Door open (sensor)`, and with a contact linked the view toggle only previews. The panel shows time since the last change and a 24 hour strip from the history layer (nothing is fetched while the panel is closed). Wiring: Zigbee (ZHA or Zigbee2MQTT door sensor, e.g. Aqara) gives `binary_sensor.<name>` with device class door; Z-Wave contact sensors likewise; ESPHome: a `binary_sensor` with `device_class: door` on a reed switch. Name it with "rack door", "server cabinet door" or "homelab door" and the wizard offers it.

## Rack lighting

A rack can have an LED strip inside it, linked to a Home Assistant light (or a switch). Rack inspector, section `Rack lighting`: the entity (lights first, then switches), where the strip runs (`perimeter`: the four vertical rails front and back plus the top and bottom front edges, `front-rails`, `top`, `all`) and the colour it shows when the light gives none (`#rrggbb`, default warm white). The import wizard offers a `light.*` named like `Rack LED`, `Server rack light`, `Homelab strip` or the rack's own name, beside the door offer; a lamp or a cabinet of a room that links the same light does not hide the offer, another rack's strip or a mounted device that links it does.

- Colour: `rgb_color`, else `color_temp_kelvin` (or `color_temp` in mireds), else the fallback colour; strength from `brightness`. Off is a dark strip, unavailable a dim grey with a dashed ring. A `switch` has no colour or brightness: it shows the fallback colour at full strength.
- Effects: a light that reports an `effect` (WLED, ESPHome) other than `none` or `Solid` breathes slowly at Balanced and up; instant (steady) at Eco, Light and reduced motion.
- Panel: a lamp button with a state ring in the header (tap switches through the guarded optimistic device path, long press or right click opens the light's device card with brightness and colour; off in replay), `Light on` or `Light off` in the capacity line, palette rows `Rack light on` and `Rack light off` (named after the rack when several have a light; none in replay).
- Twin health: a missing light reads `The light of <rack> is linked to something that is gone`, with relink or unbind. Duplicating or pasting a rack keeps the strip's style and colour, never the entity. A guest link keeps style and colour (the strip is drawn in that colour) and never the entity.
- Wiring: WLED (Home Assistant integration) gives `light.<name>` with `rgb_color`, `brightness`, `effect`; ESPHome `light` platform (`neopixelbus`, `esp32_rmt_led_strip`, `fastled`) with `effects` gives the same; a Zigbee RGB controller (ZHA or Zigbee2MQTT, e.g. a Tuya or Aqara LED controller) gives `rgb_color` and `color_temp_kelvin`; a plain relay on a 12 V strip is a `switch`. Name it with "rack led" or "rack light" so the wizard finds it.
- Cost: no real light and no shadow pass. The strip boxes are ONE merged mesh with ONE basic material; the halo (Balanced and up) is one additive ribbon mesh with vertex alpha, no texture. The colour is set when the state changes, never per frame; only an effect runs one frame callback (Balanced and up). Eco and Light draw the flat strip alone. At Detailed and Ultra no point light is added: lamps share the `pointLights` budget through `lampRank` (item-mesh.tsx), the rack strip is not ranked there, so an unranked light would exceed it. The equipment faces are lit by the halo ribbons over their edges, not by raising the shared equipment materials (one material set serves every rack, so a change there would light racks without a strip).

## Import wizard

Rack panel, Import from Home Assistant (lazy). It reads states and the registry (the Twin registry path), groups entities by device and lists likely equipment: UniFi and Ubiquiti, TrueNAS, Synology, QNAP, Unraid, Proxmox, NUT, APC, CyberPower, Pi-hole, Zigbee and Z-Wave coordinators, ESPHome boards, PDUs, network brands, anything in an area named like Homelab, Server, Rack, Network or Garage. The kind and U are guessed from a documented table (`rack-import-table.constants.ts`, sentence list `IMPORT_RULES_TEXT`). Primary, power and temperature are linked automatically; other entities of the device stay listed and can be ticked (12 extras at most). Placement is top down or by your order, with a preview; the heavy UPS takes the lowest free rows, everything else fills from the top. Apply is one undo step. Re-running never duplicates (matched by entity) and never moves an existing device.

What the wizard folds before it guesses (`rack-import-merge.utils.ts`, `rack-import-virtual.utils.ts`, `rack-import-group.utils.ts`): the same integration entered twice (every entity again with a `_2` suffix and the very same name) is ONE device, the one with the original ids; devices with the same name and a compatible maker and area (a UniFi Network and a UniFi Protect device of one Dream Machine Pro, a coordinator and its tracker, a Proxmox host and the tracker of its Dell) are ONE candidate; virtual machines (a guest model such as `VM`, or a snapshot button) are not equipment, they are named under the host that runs them ("VMs on it, shown here only"); an entity whose id names a UPS leaves the device that reports it (a phone app reporting the USB UPS of a Mac) and becomes a UPS of its own. Weak guesses stay in the list but unticked: an access point, a single smart plug, a board in the lab area. When Home Assistant gives no device registry (a token that is not an admin) the same rules run on the entity ids and friendly names.

## Example: a UniFi homelab rack

A rack with a UniFi 24 port PoE switch, a Dream Machine Pro, a Zigbee coordinator, a Proxmox server, a UPS and an LED strip. Open the rack, tap Import from Home Assistant, check the list, Apply. What the wizard proposes (synthetic home, same rules: `test/features/racks/domain/rack-import-unifi-lab.test.ts`):

| piece | kind | U | linked | found by |
|---|---|---|---|---|
| Dream Machine Pro | router `rg_router_1u` | 1 | tracker, CPU, memory, storage, uptime | maker or name (UDM, Dream Machine); the UniFi Network and UniFi Protect devices are merged and renamed |
| USW-24-PoE | PoE switch `rg_switch_24_poe` | 1 | tracker, CPU, memory, uptime | `USW` or the model `USL24PB`; the 24 and PoE come from the name (no port entity is needed) |
| Zigbee coordinator (SLZB-06P10) | coordinator tray `rg_ap_tray_1u` | 1 | tracker, chip temperature, RAM, uptime, Ethernet | `SLZB` in the maker or name; a small PoE dongle is not 19 inch gear, the tray is the closest kind |
| Thor | server `rg_server_2u` | 2 | Proxmox status (main), CPU, memory, disk, uptime | the Proxmox integration or a Dell, Ubuntu or Proxmox name; the copies and the virtual machines are folded away |
| Smart-UPS 1500 | UPS `rg_ups_2u` | 2 | state (main), battery level | `ups` in the entity id, even with no device registry row, 2U (3U from 3000 VA) |
| Rack light | the strip of the rack | none | the `light.rack_light` | a light named like Rack LED or Rack light, offered beside the door contact |

Already have pieces from an older import? The wizard shows "N pieces already in a rack can take the name and Home Assistant links of this scan" with one button: it renames them and relinks them to the scan's entities (your own extra links and a label you wrote stay) without moving them or changing their kind, in one undo step; a piece with no link at all that is the only one of its kind is taken over instead of being proposed again. When the ticked devices need more U than the rack has free, the preview names what is left out, how many U are needed and a cabinet that would hold them.

Placement from the top: gateway U42, switch U41, coordinator U40, server U38 to 39, UPS at the bottom (U1 to 2). Adjust a row in the wizard before Apply: another kind in the Kind list (a 1U server, a 3U UPS), a tick for an extra entity, a new name; after Apply every piece has an inspector for the same changes. A guess that is wrong for your home is a row of `rack-import-table.constants.ts` (words on the maker, model, name or entity ids) or `rack-import-kinds.constants.ts` (name rules, which roles sit at the bottom).

## Twin health, palette, tools

Findings: a linked rack device or door contact whose entity is gone (existing `missing-entity` family, names the device and rack), `rack-unracked:<device>` (devices in a Homelab like area that are not in a rack, low priority, not scored, fix `Add to rack`), `rack-door-open:<rack>` (door open longer than `alertMin`, default 10 minutes, snoozable, quiet in replay). A notice appears in the Notices tray when a rack door is open while an alarm panel is armed (display only). Tools tile `Racks`, palette rows `Open rack <name>`, shortcuts overlay group `Rack panel`. The network layer is unchanged: rack kinds are not in its role table.

## Other views

2D editor: a rack is a footprint with a front bar and `Name 12U`; mounted equipment is not drawn and size fields are hidden. Walkthrough: racks collide (solid). Guest: racks draw, nothing is linked. Mounted items are skipped by floor logic through `floorItems` and `isMounted` (`rack-consumers.utils.ts`).

## Performance

One rig per rack: merged geometry per material, shared materials, ONE instanced LED mesh, fans as separate small meshes (Balanced and above), door meshes, no per frame work at Eco and Light, LED colours update only when a scoped signature changes. Measured on a 42U cabinet with 21 devices and 281 LEDs (pure counting, rig output): Eco and Light 5 merged meshes and 504 triangles, Balanced 9 and 4,848, Detailed 21 and 9,300, plus the LED mesh, doors and (while selected) the outline. Measured with `scripts/perf/runtime-bench.mjs` (idle, 10 s, 800x500, software GL, production build, fixture Home Assistant, a copy of the owner's plan, two alternating runs each) on the same plan with 3 racks in the Office (42U cabinet with 16 devices, 24U cabinet with 12, open 12U frame with 7: 35 devices, about 105 linked entities) and without any rack. Eco: draw calls per frame 1,363 against 1,353, triangles 132,100 against 133,200 (both inside the run to run spread of live data), frame callback 6.6 against 6.4 ms, 61 more scene objects (41 meshes), React commits per second 1.4 against 2.0 (no difference in kind: the rack panel is closed and nothing renders per frame). Balanced: draw calls 3,298 against 3,069 (+7 %), triangles 479,500 against 463,200 (+3.5 %), frame callback 16.2 against 15.1 ms, 156 more meshes, commits 1.95 against 2.25 per second. Costs scale with the devices drawn at Balanced and above (fans, faceplate detail), not at Eco. The Rack panel, the picker and the wizard are lazy chunks; the production bundle share of the racks is in [performance-load.md](performance-load.md) (291 KB raw of static JS, 32 KB of it up front, 14.8 KB of CSS, all lazy).

## Testing locally

`node scripts/perf/fake-ha.mjs --unifi-lab` adds the SYNTHETIC UniFi home lab of the example above as the integrations register it (two devices for one Dream Machine Pro, a Proxmox host entered twice with its VMs, a UPS that only exists as two phone app sensors, a Zigbee rack light, and the cameras, access point and plug that are not rack equipment). `node scripts/perf/fake-ha.mjs --homelab` adds a SYNTHETIC homelab (gateway, PoE switch, NAS, servers, UPS, PDU, door contact, WLED strip light `light.rack_led`, area Homelab) to the fake Home Assistant.

## Limits

Equipment depth is checked against the rack's mounting depth; 2 post frames take short gear only. Weight and watts are declared estimates unless a sensor is linked. No `Rack heat` overlay layer (skipped: not a cheap registration). The Racks tile cannot open the catalog on the Rack category (no API), it only says so.
