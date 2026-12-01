# Catalog split audit: empty furniture, separate parts

Furniture is an empty carcass; sinks, hobs, ovens, hoods, pillows, printers and other things that sit on or in it are their own catalog pieces that can go anywhere (on the floor, on a counter, a desk, a shelf, a bed) at any height and rotation, and link to Home Assistant like any device. How it works: [catalog.md](catalog.md) (the `legacy`, `splitInto` and `perch` fields of `Def`) and [plan-editor.md](plan-editor.md) (the "Separate parts" command and how a piece rests on a surface).

Saved plans are never rewritten: an old composite keeps its kind id, size and look, is no longer offered in the catalog (`legacy: true`) and is replaced only when the owner runs "Separate parts" (inspector, one piece) or "Separate built-in parts in this plan" (command palette and the Furniture tools, every piece), one undo step. Each row below: the legacy kind, what is baked into it, the empty carcass that replaces it and the separate items.

# Kitchen and appliances (KitchenSplit)

## Composites made legacy

| legacy kind | what is baked in | empty carcass | separate items |
|---|---|---|---|
| `kt_hob_oven` | glass gas hob with 4 burners, oven front and controls | `kt_base_oven_housing` (empty oven niche and a drawer) | `kt_hob_gas_black_4`, `kt_oven_front_black` (hidden one-off; the library ovens `ap_oven_built_in`, `kt_oven_double`... fit the niche) |
| `kt_sink_unit` | black granite sink, gooseneck tap, dish rack with cutlery | `kt_base_sink_empty` | `kt_sink_granite_tap`, `kt_dish_rack_black` |
| `kt_wall_unit_hood` | slim black extractor hood | `kt_wall_unit_slim` | `kt_hood_slim_black` |
| `kt_fridge_steel` | planner board and 17 magnets on the door | `kt_fridge_steel_plain` | `kt_fridge_magnets` |
| `sink_unit` | steel sink with drainer, tap, soap dispenser, sponge | `sink_unit_plain` | `kitchen_sink_steel_tap` |
| `kettle_set` | kettle, toaster, two mugs (a loose set: no furniture) | `kettle_mat` (worktop mat) | `kettle_steel_black`, `toaster_steel`, `mug_terracotta`, `mug_blue` |
| `ap_oven_tower` | oven (controls, knobs, door) in a tall unit | `ap_tall_unit_oven_removed` | `ap_oven_tower_front` (hidden one-off) |
| `ap_washer_dryer_tower` | two machines stacked | `ap_washer_front` (identical to the lower machine) | `ap_dryer_stacked` (hidden one-off) |
| `ap_ironing_board` | iron on the board | `ap_ironing_board_bare` | `ap_iron_steam` |
| `ap_coffee_espresso` | cup on the drip tray | `ap_coffee_espresso_bare` | `ap_cup_espresso` (hidden) |
| `ap_coffee_pod` | cup on the drip tray | `ap_coffee_pod_bare` | `ap_cup_capsule` (hidden) |

Hidden one-offs are `legacy` lifts kept so a separated plan looks identical; the drawer offers the hand made library items instead.

## New standalone library (all usable on the floor, a counter or any surface)

Marked `perch: true` unless noted, so they rest on what is under them.

- Sinks, each with its tap: `kt_sink_steel_drainer`, `kt_sink_steel_double`, `kt_sink_steel_single`, `kt_sink_belfast`, `kt_sink_ceramic_dropin`, `kt_sink_bar_round`, `kt_sink_utility` (floor standing, not perched), plus the lifted `kt_sink_granite_tap` and `kitchen_sink_steel_tap`. Taps alone: `kt_tap_mixer_chrome`, `kt_tap_gooseneck_black`, `kt_tap_pullout_steel`.
- Hobs, burners and zones glow with the linked entity: `kt_hob_gas_steel_4`, `kt_hob_gas_wok_5`, `kt_hob_gas_domino_2`, `kt_hob_ceramic_4` (electric), `kt_hob_electric_domino_2`, `kt_hob_induction_domino_2`, `kt_hob_induction_flush_4`, `kt_hob_induction_5`, `kt_hob_induction_flex_90`, `kt_hob_induction_portable`, `kt_hob_hotplate_double`, `kt_hob_camping_gas_2`, and the lifted `kt_hob_gas_black_4`; the existing `ap_hob_induction` is now perched too. Search finds them by stove, cooktop, induction, hob, plate, electric stove.
- Ovens and cooking: `kt_oven_double`, `kt_oven_compact`, `kt_oven_steam`, `kt_oven_combi_microwave`, `kt_warming_drawer`, `kt_coffee_built_in`, `kt_oven_mini_countertop`. Hoods (wall): `kt_hood_slim_60`, `kt_hood_slim_90`, `kt_hood_telescopic_60`, `kt_hood_canopy_90`, `kt_hood_downdraft_60` (perched). Range cookers (floor): `kt_range_60_electric`, `kt_range_90_electric`, `kt_range_110_dual_fuel`.
- Existing small appliances now perched: `ap_microwave`, `ap_coffee_espresso`, `ap_coffee_pod`, `ap_kettle`, `ap_toaster`, `ap_stand_mixer`, `ap_air_fryer`, `ap_hob_induction`.


## Looked at, nothing separable baked in

`base_cabinet`, `tall_cabinet`, `fridge`, `stove`, `washer`, `trash_bin`, `kt_base_dark`, `kt_base_drawers`, `kt_base_corner_filler`, `kt_tall_dark`, `kt_wall_unit`, `kt_boiler`, `kt_backsplash`, `kt_dining_*`, `kt_microwave`, `kt_air_fryer`, `kt_kettle`, `ap_hood_chimney`, `ap_ceiling_hood_island`, `ap_dishwasher*`, `ap_fridge_*`, `ap_freezer_chest`, `ap_microwave_built_in`, `ap_drying_rack`, `ap_stand_mixer`. Left whole on purpose: the freestanding cookers `stove`, `ap_stove_60`, `ap_range_90` (the hob and ovens ARE the appliance; the standalone hobs and ovens are in the library above) and the wine fridge and cabinet `ap_wine_fridge`, `ap_wine_cabinet` (the bottle ends are 1.6 cm discs that only make sense inside the glass door).

# Furniture, decor, office, bath, outdoor (DecorSplit)
Every row is a legacy composite (hidden from the drawer, still drawn in saved plans) with the empty carcass that replaces it and the separate items lifted off it. Carcasses are named `<legacy id>_empty` unless the row says otherwise; lifted items are hidden remnants `<legacy id>_<thing>` kept so that "Separate parts" gives a plan that looks identical (the exact part-for-part match is tested in `test/features/catalog/domain/catalog-splits.utils.test.ts`); the drawer offers the hand made library listed at the end instead. The recipes are in `src/features/catalog/domain/catalog-splits-*.utils.ts`.

## Bedroom (decor/bedroom, home bedroom)

| kind id | label | what is baked in (part indices) | plan: new empty kind -> separate items | status |
|---|---|---|---|---|
| bd_bed | Bed 160x200 white frame, camel throw | grey blanket 5+11, camel throw 6+7+12, pillows 8,9, back pillows 17,18, lumbar cushion 19, dark folded blanket 10 | bd_bed_empty -> bd_bed_pillow x2, bd_bed_pillow_back x2, bd_bed_cushion, bd_bed_blanket_grey, bd_bed_throw_camel, bd_bed_blanket_dark | done |
| dc_bed_single_90 | Single bed 90 x 200 | duvet 6, fold 7, pillow 8, throw n-2, duvet seam n-1 | dc_bed_single_90_empty -> _duvet, _pillow, _throw | done |
| dc_bed_single_120 | Small double bed 120 x 200 | same pattern | dc_bed_single_120_empty -> _duvet, _pillow, _throw | done |
| dc_bed_double_140 | Double bed 140 x 200 | duvet 6,7,n-1, pillows 8,9, throw n-2 | dc_bed_double_140_empty -> _duvet, _pillow, _pillow_b, _throw | done |
| dc_bed_queen_160 | Queen bed 160 x 200 | same pattern | dc_bed_queen_160_empty -> _duvet, _pillow, _pillow_b, _throw | done |
| dc_bed_king_180 | King bed 180 x 200 | same pattern | dc_bed_king_180_empty -> _duvet, _pillow, _pillow_b, _throw | done |
| dc_bed_king_200 | Super king bed 200 x 200 | same pattern | dc_bed_king_200_empty -> _duvet, _pillow, _pillow_b, _throw | done |
| dc_bed_kid | Kids bed with rails | blanket 2, pillow 3 | dc_bed_kid_empty -> _blanket, _pillow | done |
| dc_bed_bunk | Bunk bed | blankets 6,10, pillows 7,11 | dc_bed_bunk_empty -> _blanket_low, _blanket_high, _pillow x2 | done |
| dc_bed_canopy | Canopy bed 160 x 200 | duvet 2, pillows 3,4, bolster 22 | dc_bed_canopy_empty -> _duvet, _pillow x2, _bolster | done |
| dc_bed_day | Daybed | cushions 23,24,25 | dc_bed_day_empty -> _cushion_sage, _cushion_green, _cushion_ochre | done |
| dc_crib | Baby crib | blanket 6, pillow 7 | dc_crib_empty -> _blanket, _pillow | done |
| dc_wardrobe_walkin | Walk-in closet with rail | hanging garments 14-21 with hooks 32-39, short garments 22-28, shoe boxes 29,30, round bag 31 | dc_wardrobe_walkin_empty -> _coats, _tops, _shoebox x2, _bag | done |

Examined and clean (nothing separable): bd_nightstand, bd_wardrobe_sliding, bd_tv_wall (the wall TV is itself the device), bd_rug_dark, bd_ceiling_light, dc_night_drawer, dc_night_scandi, dc_night_round, dc_wardrobe_sliding_150, dc_wardrobe_sliding_200, dc_wardrobe_sliding_250 (mirror door is part of the door), dc_wardrobe_hinged_100, dc_wardrobe_hinged_150, dc_wardrobe_kids (door stickers are decoration), dc_dresser_6, dc_dresser_4, dc_chest_tall_5, dc_chest_tall_slim.

## Living: sofas, seating, TV bench, shelves (base living, decor seating, home living)

| kind id | label | what is baked in (part indices) | plan: new empty kind -> separate items | status |
|---|---|---|---|---|
| ektorp | EKTORP 3-seat sofa | scatter cushions 16, 17 | ektorp_empty -> ektorp_pillow_terra, ektorp_pillow_cream | done |
| kivik_corner | KIVIK corner sofa | scatter cushions 18, 19 | kivik_corner_empty -> kivik_pillow_terra, kivik_pillow_ochre | done |
| poang | POANG armchair | scatter cushion 15 | poang_empty -> poang_pillow | done |
| besta_tv | BESTA TV bench + TV | TV on stand 10-13, 20, 21 (entity + light); streaming box 14; plant 15-16 | besta_tv_empty (BESTA TV bench) -> besta_tv_tv, besta_tv_box, besta_tv_plant | done |
| billy | BILLY bookcase | storage boxes 10, 22, 23, 24; book rows 11-15, 18-21; leaning book 35; vase+plant 16-17; folded linen 36; plate 37 | billy_empty -> billy_boxes_a, billy_books_a/b, billy_book_lean, billy_vase_plant, billy_box_red/blue/mustard, billy_linen, billy_plate | done |
| kallax | KALLAX shelf 4x2 | 4 labelled bins 9+25+29, 10+26, 16+27, 22+28; book rows 11-15, 17-20; vase 21; vase+plant 23-24 | kallax_empty -> kallax_bin_*, kallax_books_a/b, kallax_vase, kallax_vase_plant | done |
| lack_coffee | LACK coffee table | fruit bowl 6-8; book stack 9, 10, 14, 15; cup 11; magazine 12 | lack_coffee_empty -> lack_coffee_fruit_bowl, _books, _cup, _magazine | done |
| lack_side | LACK side table | plant 6-7; book stack 8-9 | lack_side_empty -> lack_side_plant, lack_side_books | done |
| coat_rack | Coat rack | coat 7, shoulder bag 8, hat 9, bag 10 | coat_rack_empty -> coat_rack_coat_green, _bag_brown, _hat, _bag_blue | done |
| shoe_rack | Shoe rack | 5 pairs of shoes (9+15+20, 10+16+21, 11+17+22, 12+18, 13+19); bag 14 | shoe_rack_empty -> shoe_rack_shoes_*, shoe_rack_bag | done |
| malm_bed | MALM bed 160 | duvet 12-15, 21-28; throw 16; pillows 17, 18; cushion 19; bolster 20 | malm_bed_empty -> malm_bed_duvet, _throw, _pillow (x2), _cushion, _bolster | done |
| bed_frame | Bed frame 140 | duvet 13, 14, 19-23; throw 15; pillows 16, 17 | bed_frame_empty -> bed_frame_duvet, _throw, _pillow (x2) | done |
| malm_night | MALM nightstand | book 7; dish 8 | malm_night_empty -> malm_night_book, malm_night_dish | done |
| hemnes_chest | HEMNES chest of 6 drawers | plant 18-19; photo frame 20-21 | hemnes_chest_empty -> hemnes_chest_plant, hemnes_chest_frame | done |
| dc_sofa_modern_3xl | Sofa, 3-seat large | scatter cushions 22, 23 | dc_sofa_modern_3xl_empty -> dc_sofa_modern_3xl_pillow_l/_r | done |
| dc_sofa_scandi_2 / _3 | Scandinavian sofas | scatter cushions 18, 19 / 22, 23 | *_empty -> dc_sofa_scandi_pillow_l/_r (shared) | done |
| dc_sofa_l_right / _left / _small_right / _small_left | L-shaped sofas | scatter cushion 14 | *_empty -> dc_sofa_l_pillow (shared) | done |
| dc_ottoman_tray_90 | Ottoman with tray | tray 6, 7 | dc_ottoman_tray_90_empty -> dc_ottoman_tray_90_tray | done |
| lv_friheten_corner | FRIHETEN corner sofa bed | scatter cushions 17, 18; throw 19, 20 | lv_friheten_corner_empty -> lv_friheten_pillow_grey, _pillow_sand, _throw | done |
| lv_hall_bench | KALLSO bench + drawer unit (the hall as built) | seat 0, aprons 1-2, legs 3-6, shoe shelves 7-18, gussets 19-20, grey drawer unit 21-23, seat pads 24-26, shoes 27-28 | in ONE step: lv_hall_bench_frame (hidden, hall height), lv_hall_bench_shelves (hidden), lv_hall_drawer_unit_grey (offered), lv_hall_bench_pad_a/b/c, lv_hall_bench_shoe (x2). Round one (`lv_hall_bench_empty`, bench with drawer unit, what plans separated earlier hold) is itself legacy and separates into the same frame, shelves and drawer unit | done |
| lv_coat_wall | KALLSO hat racks pair, with coats | rack 0-17, rack 18-35, coats 36, 37 | lv_coat_wall_rack (hidden, 74 cm) x2, lv_coat_wall_coat_green, _coat_navy; `lv_coat_wall_empty` (the two racks) is legacy and separates into the two racks | done |
| lv_kallso_bench | KALLSO bench with shoe storage 80 x 38 x 56 cm | two slatted shoe shelves 7-18 | lv_kallso_bench_frame (seat, aprons, A legs, screws; offered) -> lv_kallso_bench_shelves (hidden) | done |

Seat and back cushions that form the sofa itself (and armchair seat pads, bench seat cushions, bean bags, poufs) stay in the carcass: they are the seating surface, not loose objects.

Clean (examined, nothing separable): hemnes_night, pax, wardrobe, dc_sofa_modern_2, dc_sofa_modern_3, dc_loveseat, dc_sofa_module_corner, dc_sofa_module_seat, dc_chesterfield_2, dc_chesterfield_3, dc_sofabed_2, dc_sofabed_3, dc_armchair_wingback, dc_armchair_lounge, dc_armchair_tub, dc_armchair_scandi, dc_armchair_rocking, dc_beanbag_90, dc_beanbag_110, dc_stool_wood, dc_stool_wood_low, dc_pouf_45, dc_pouf_60, dc_ottoman_70, dc_ottoman_storage_100, dc_bench_hall_100, dc_bench_bed_140, dc_bench_dining_160, all dc_chair_dining_*, dc_stool_bar_*, dc_chair_office_*, lv_kallax_oak_3x4, lv_coffee_table_tall, lv_coffee_table_low, lv_sideboard_oak_black, lv_shoe_cabinet_oak (drawer insides are structural), lv_kallso_hat_rack (one rack, already a piece of its own), lv_rug_*, lv_doormat_black, lv_mirror_floor_black, lv_art_*, lv_bamboo_rack, lv_entry_table_marble (small ceramic/metal details 9, 10 are detail-only trims, left in place), lv_network_cabinet, lv_fuse_box, lv_ceiling_*_led, lv_sheer_curtain_door.

### KALLSÖ hall pieces (KallsoSplit)

The hall of the owner's plan is a KALLSÖ bench with shoe storage, three seat pads, shoes and a grey drawer unit at its end (`lv_hall_bench`), and a pair of KALLSÖ hat racks with two coats (`lv_coat_wall`). Both are legacy composites; "Separate parts" turns each into all its pieces in ONE step (recipes and the two rounds: `catalog-splits-kallso.utils.ts`, builders and the new kinds: `catalog-kallso.utils.ts`, the real bench's split: `catalog-splits-living.utils.ts`). The first round, the carcasses `lv_hall_bench_empty` and `lv_coat_wall_empty` that a plan separated earlier holds, keeps its id and parts and is itself a legacy piece that separates again, so no saved plan is stranded.

| piece | in the drawer | notes |
|---|---|---|
| `lv_kallso_bench_frame` | yes | KALLSÖ bench seat and frame without the shoe shelves, 80 x 38 x 56 cm (the real IKEA measure), floor standing; the carcass of the legacy `lv_kallso_bench` |
| `lv_kallso_shoe_storage` | yes | slatted shoe storage, two slatted shelves and a pine top, 64 x 30 x 41 cm: stands alone or under the bench (it fits between the legs, inner faces at 32 cm, under the aprons at 47 cm); things rest on its top (`surfaceTop`), lower shelves take a manual elevation |
| `lv_kallso_seat_pad`, `lv_shoes_pair_black` | yes | loose, `perch`: a pad on the bench seat at 56 cm, shoes on a seat, a top or the floor |
| `lv_hall_drawer_unit_grey` | yes | the grey drawer unit lifted off the hall bench, one wide drawer with a handle, 50 x 40 cm (36 cm body plus the front and the handle); floor standing (not `perch`) |
| `lv_kallso_hat_rack` | yes | one hat rack 80 x 32 cm, wall piece (unchanged) |
| `lv_hall_bench_frame`, `lv_hall_bench_shelves`, `lv_hall_bench_pad_a/b/c`, `lv_hall_bench_shoe`, `lv_coat_wall_rack`, `lv_coat_wall_coat_*`, `lv_kallso_bench_shelves` | no (hidden remnants) | the exact parts of the hall as built (the hall bench is squeezed to a 53.8 cm seat and 76 cm shelves so the bounds saved plans were placed with stay put), kept so a separated plan looks identical |

The split kit gained three options for this: `carcass.fit` (a carcass smaller than the legacy footprint, centred on its own parts, `splitInto[0]` carries the offset: the bench frame beside its drawer unit, one hat rack of two), `carcass.hidden` and `Lift.floor` / `Lift.brand`.

## Storage, tables, kitchen decor (decor storage, tables, kitchen)

| kind id | label | what is baked in (part indices) | plan: new empty kind -> separate items | status |
|---|---|---|---|---|
| dc_bookcase_tall_80 | Bookcase, tall 80 x 30 | books rows 6-13, 17-24, 26-33; wooden bowls 15, 35 | dc_bookcase_tall_80_empty -> _books, _books_2, _books_3 (rows), _bowl (x2) | done |
| dc_bookcase_tall_120 | Bookcase, tall wide 120 x 32 | 4 book rows (14 books each), flat stack 36-38 | dc_bookcase_tall_120_empty -> _books .. _books_4, _book_stack | done |
| dc_bookcase_low_120 | Bookcase, low 120 x 30 | book row 6-19, bowl 21 | dc_bookcase_low_120_empty -> _books, _bowl | done |
| dc_bookcase_ladder | Ladder shelf 60 x 50 | book rows 8-13, 16-20; pot + plant 14-15 | dc_bookcase_ladder_empty -> _books, _books_2, _plant | done |
| dc_shelf_open_industrial | Open shelving unit 90 x 35 | book rows 10-15, 19-23; pot + plant 16-17; box with label 18, 24 | dc_shelf_open_industrial_empty -> _books, _books_2, _plant, _crate | done |
| dc_wall_shelves_3 | Wall shelves, 3 rows | book row 1-5; pot + plant 11-12; dark box 13; vase 19; brass orb 20 | dc_wall_shelves_3_empty -> _books, _plant, _box, _vase, _orb | done |
| dc_wall_shelves_2 | Wall shelves, 2 rows | book row 1-5; pot + plant 11-12; dark box 13 | dc_wall_shelves_2_empty -> _books, _plant, _box | done |
| dc_wall_shelf_single | Wall shelf, single | book row 1-5 | dc_wall_shelf_single_empty -> _books | done |
| dc_tv_unit_150 / _180 / _220 | TV unit, low | media player box + LED 11-12 (no TV was baked in) | dc_tv_unit_N_empty -> dc_tv_unit_N_media_box | done |
| dc_hall_tree | Hall tree with bench and hooks | book row 18-21 on the shelf; seat pad 17 | dc_hall_tree_empty -> _books, _seat_pad | done |
| dc_coat_rack_wall | Wall coat rack | jacket 11, 13; leather bag 12, 14, 15 | dc_coat_rack_wall_empty -> _jacket, _bag | done |
| dc_basket_blanket | Basket with blankets | rolled blankets 6-7 | dc_basket_blanket_empty -> _blankets | done |
| dc_wine_rack | Wine rack, floor | 23 bottles (3 parts each) 9-77 in 5 rows | dc_wine_rack_empty -> _bottles_5 (x3 rows), _bottles_4 (x2 rows) | done |
| dc_display_cabinet | Display cabinet, glass doors | 12 ornaments 18-29 in 3 rows of 4 | dc_display_cabinet_empty -> _vases_low, _bowls, _vases_high | done |
| dc_coffee_wood_110 | Coffee table, wood with shelf 110 x 60 | book 8, magazine 9 on the lower shelf | dc_coffee_wood_110_empty -> _book, _magazine | done |
| dc_coffee_wood_90 | Coffee table, wood square 90 x 90 | book 8, magazine 9 | dc_coffee_wood_90_empty -> _book, _magazine | done |
| dc_dressing_table | Dressing table with mirror | blush tray 13, perfume 14, cream jar 15-16 | dc_dressing_table_empty -> _tray, _perfume, _jar | done |
| dc_bar_cart | Bar cart 80 x 40 | 3 bottles 12-14, 2 glasses 15-16, ceramic tray 17, terracotta vase 18 | dc_bar_cart_empty -> _bottles, _glasses, _tray, _vase | done |

Examined and clean (nothing separable; trims, handles, feet, doors, backs stay in the furniture): STORAGE: dc_sideboard_scandi_120, dc_sideboard_scandi_160, dc_sideboard_slat_180, dc_sideboard_classic_160, dc_sideboard_classic_200, dc_shoe_cabinet, dc_trunk, dc_basket_40, dc_basket_30. TABLES: dc_table_dining_140/180/220, dc_table_dining_metal_160, dc_table_dining_rustic_200, dc_table_extend_closed/open, dc_table_round_90/110/130, dc_table_oval_180/220, dc_table_bar_120, dc_table_bar_round, dc_coffee_round_80/60, dc_coffee_nest, dc_coffee_glass, dc_coffee_marble_round/rect, dc_side_round, dc_side_c, dc_side_drum, dc_console_120, dc_console_160, dc_desk_120/140/160, dc_desk_l_right/left, dc_desk_corner_right/left, dc_desk_standing (keypad and cable tray are part of the desk), dc_desk_kids, dc_stool_vanity. KITCHEN: dc_island_120/180/240, dc_pantry_60/90, dc_cabinet_corner_base, dc_cabinet_corner_wall. Note: wall-kind remnants (wall shelves, coat rack) inherit wall: true from the kit, so they are not perch items.

## Decor, fun, walls, plants, lights

| kind id | label | what is baked in (part indices) | plan: new empty kind -> separate items | status |
|---|---|---|---|---|
| dc_vase_set | Vase set, three ceramics | 3 vases (0, 1+band 3, 2) | dc_vase_set_empty (cream vase) -> dc_vase_set_terracotta, dc_vase_set_blue | done |
| dc_vase_flowers | Vase with flowers | bouquet: stems, blooms, leaves (1..end) | dc_vase_flowers_empty (vase) -> dc_vase_flowers_bouquet | done |
| dc_candles_3 | Candles, set of three | 3 candles with wicks and flames (1-3, 4-6, 7-9), board 0 | dc_candles_3_empty (board) -> dc_candles_3_tall, _mid (keeps the light), _short | done |
| dc_books_stack_small | Stack of books, small | 4 books with page edges (0+5, 1+6, 2+7, 3+8), small vase 4 | dc_books_stack_small_empty (red book) -> _blue, _yellow, _green, _vase | done |
| dc_books_stack_large | Stack of coffee-table books | 6 books (0+7 ... 5+12), small vase 6 | dc_books_stack_large_empty -> _blue, _yellow, _green, _cream, _purple, _vase | done |
| dc_cushions_sofa_3 | Sofa cushions, set of three | 3 cushions with seam and button (0/4/7, 1/5/8, 2/6/9), lumbar 3 | dc_cushions_sofa_3_empty (terracotta) -> _cream, _blue, _lumbar | done |
| dc_floor_cushions_stack | Floor cushions, stack of three | 3 floor cushions (0-3, 4-7, 8-11) | dc_floor_cushions_stack_empty -> _sage, _mustard | done |
| dc_tv_decor_set | TV console decor set | soundbar (0,1,12-14), 4 books (2-5), tall vase+foliage (6,7), small plant (8,9), bowl+ball (10,11) | dc_tv_decor_set_empty (soundbar) -> _books, _vase, _plant, _bowl | done |
| dc_fireplace_mantel | Fireplace with mantel | firewood logs 7-9 | dc_fireplace_mantel_empty -> dc_fireplace_mantel_logs | done |
| dc_fireplace_stone | Fireplace with stone chimney breast | firewood logs 21-22 | dc_fireplace_stone_empty -> dc_fireplace_stone_logs | done |
| dc_divider_cubes | Cube shelf divider | books 9-14 and 19-23, 3 storage bins (15+26, 18+27, 24+28), plant 16-17 | dc_divider_cubes_empty -> _books_a, _books_b, _bin_terracotta, _bin_blue, _bin_sage, _plant | done |
| dc_guitar_stand | Acoustic guitar on a stand | guitar 5-24 | dc_guitar_stand_empty (stand) -> dc_guitar_stand_guitar (offered) | done |
| dc_kids_table_set | Kids table with two chairs | 2 chairs (5-8+15, 9-12+18) | dc_kids_table_set_empty (table) -> dc_kids_chair_red, dc_kids_chair_yellow (offered) | done |
| dc_kids_toybox | Toy box | 3 balls 2-4, block 5 | dc_kids_toybox_empty -> _ball_yellow, _ball_red, _ball_green, _block | done |
| dc_kids_blocks | Toy blocks, tower | 8 blocks (0..7) with faces 8-10 | dc_kids_blocks_empty (blue block) -> _red, _yellow, _green, _blue_top, _red_top, _roof, _flat | done |
| dc_kids_shelf | Kids toy shelf | 3 fabric bins (5+8+19, 6+9+20, 7+10+21), 2 plush toys (12+15+16, 13+17+18), toy 14 | dc_kids_shelf_empty -> _bin_blue/_yellow/_red, _plush_pink, _plush_brown, _toy | done |
| dc_pet_bed_dog | Dog bed with bolster | chew toy 5 | dc_pet_bed_dog_empty -> dc_pet_bed_dog_toy | done |
| dc_cat_tree_150, dc_cat_tree_90 | Cat trees | toy ball 9 | dc_cat_tree_*_empty -> dc_cat_tree_ball | done |
| dc_aquarium_60 / _100 / _150 | Aquarium with cabinet | 3 plants (16-21), 3 fish (22-30), rock 33 (bubbles 31-32 stay: tied to the tank) | dc_aquarium_*_empty -> dc_aquarium_plant_a/b/c, _fish_orange/yellow/blue, _rock (shared by all three sizes) | done |
| dc_gallery_3 | Picture row, 3 frames | 3 frames (0-9, 10-19, 20-35) | dc_gallery_3_empty (first frame) -> _white, _wood | done |
| dc_gallery_6 | Gallery wall, 6 frames | 6 frames (0-10, 11-20, 21-30, 31-46, 47-56, 57-66) | dc_gallery_6_empty (first frame) -> _white, _oak, _leaf, _walnut, _wide | done |
| pl_boston_fern_stand | Boston fern on a stand | pot, soil, foliage 4-6 on the stand 0-3 | pl_boston_fern_stand_empty (plant stand) -> pl_boston_fern_stand_plant | done |
| pl_pothos_stand_85 | Pothos on a plant stand | pot, soil, foliage 4-6 on the stand 0-3 | pl_pothos_stand_85_empty -> pl_pothos_stand_85_plant | done |
| wall_art | Wall pictures | 3 frames (0-3, 4-6, 7-9) | wall_art_empty (first frame) -> wall_art_square, wall_art_green | done |
| wall_shelf | Wall shelf | 5 books 3-7, plant 8-9, small pot 10 | wall_shelf_empty -> wall_shelf_books, _plant, _pot | done |
| dc_succulents / pl_succulent_trio / dc_plant_succulents | Succulent trios | pots share ONE foliage box (not separable without changing geometry) | left as a single object | not split |

Examined and clean (single objects, nothing separable): HOME: dc_vase_floor, dc_lantern_floor, dc_candelabra, dc_clock_wall, dc_clock_grandfather, dc_throw_blanket, dc_floor_cushion_60, dc_stove_woodburner, dc_divider_folding, dc_divider_slat. FUN: dc_piano_upright, dc_piano_digital, dc_piano_grand, dc_piano_stool, dc_kids_playmat, dc_kids_tent, dc_pet_bed_round_60, dc_pet_bed_round_80. LIGHTS (all 31: pendants, chandeliers, tracks, floor/table lamps, sconces, LED and string/fairy lights are single fixtures, no baked-in table). WALLS: single art, mirrors, rugs, curtains, blinds. PLANTS (17) and PLANTS_V2 plants in their own pot (a plant in a pot is one object), hanging plants, terrarium, pampas/eucalyptus vases (foliage is one part tied to the vase). BASE_DECOR: ceiling_light, hektar_floor, floor_lamp, fado, ac, marker, echo_dot, plant, rug, custom, curtain, mirror, door_mat, column, column_round, balcony_railing.

## Office, AV gadgets, base desks and basins

| kind id | label | what is baked in (part indices) | plan: new empty kind -> separate items | status |
|---|---|---|---|---|
| of_desk_wood_led | Oak-top desk with ALEX drawers and LED | desk mat 24, keyboard 25 35-37, mouse 26, laptop 27 28 32, speaker 29 33 34 | of_desk_wood_led_empty -> mat, keyboard, mouse, laptop, speaker | done |
| of_desk_mini | Mini desk, white | two books in the cubby 6 16, 7 17 | of_desk_mini_empty -> teal book, black book | done |
| of_printer_3d | 3D printer on LACK-style low table | printer 8-17 19 20 22-24, filament spool 18 21 | of_printer_3d_table -> printer (carries the HA entity), spool | done |
| eket_open_35_books | EKET open compartment with books | six books 6-17 | eket_open_35_books_empty (same look as eket_open_35) -> row of six books | done |
| of_sofa_bed_grey | Grey 2-seat sofa bed | back cushions 6 and 7, throw 8 9 | of_sofa_bed_grey_empty -> two cushions, throw | done |
| of_kallax_white_2x4 | KALLAX shelf 2x4 white | book rows 9-20, 21-32, 33-44; fabric bins 45 48, 46 49; vase 47 | of_kallax_white_2x4_empty -> 3 book rows, 2 bins, vase | done |
| micke | MICKE desk (catalog-base-dining) | keyboard 8 13-15, mouse 9, mug 10, notebooks 11 12 | micke_empty -> keyboard, mouse, mug, notebooks | done (applied by KitchenSplit's splitDining) |
| desk_led | Desk with LED backlight (catalog-base-dining) | mat 6, monitor 7-10 23, keyboard 11 17 18, mouse 12, lamp 13-15 22, mug 16 | desk_led_empty -> mat, monitor, keyboard, mouse, lamp, mug | done (same) |
| bookcase | Bookcase (catalog-base-dining) | books 8-12, 13, 14-17, 20-22, 34; plant vase 18 19; basket 23; frame 24 33 | bookcase_empty -> 5 book groups, plant vase, basket, frame | done (same) |
| godmorgon | GODMORGON vanity (catalog-base-dining) | towel 12 13 17, soap dispenser 11 | godmorgon_empty -> towel, dispenser | done (same) |
| bathtub | Bathtub (catalog-base-dining) | soap bar 11 | bathtub_empty -> soap bar | done (same) |
| basin | Washbasin (catalog-base-dining) | soap bar 9 | basin_empty -> soap bar | done (same) |
| ap_tv_32_stand, ap_tv_43_stand, ap_tv_55_stand, ap_tv_65_stand, ap_tv_75_stand | TV N" on a low stand | set-top box 21 22, TV with foot plate and neck 23-29 (HA entity and light go to the TV) | ap_tv_N_stand_empty (low media console, the console is real furniture with legs, doors, shelf) -> shared set-top box, TV | done |

Examined and clean (nothing separable): of_monitor_ultrawide, of_server_odin, of_alex_drawers, of_alex_drawers_tall, eket_door_35, eket_door_35_shallow, eket_open_35, eket_open_35_shallow, eket_door_35x70, eket_door_70x35, eket_drawers_35, eket_open_70x35, of_chair_ergo_black, of_chair_ergo_grey, of_bean_bag, of_hektar_stand, of_hektar_head, of_rug_geo, of_stool_round, of_dehumidifier, of_curtain_grey_sheer, of_curtain_dark, of_ceiling_round, of_art_panorama, of_wall_plant, of_desk_lamp_small, of_wardrobe_oak, of_chest_white_3, of_table_low_black, of_radiator_white, of_lamp_arm_white, markus, desk_chair, toilet, radiator; ap_robot_vacuum, ap_robot_dock, ap_stick_vacuum_wall, ap_speaker_mini, ap_speaker_smart, ap_display_smart, ap_tv_*_wall (wall bracket is part of the device), ap_soundbar, ap_console_game, ap_console_box, ap_router, ap_router_mesh, ap_nas, ap_printer_3d (enclosed printer, one device), ap_plug_strip, ap_doorbell_chime, ap_thermostat_*; all SENSORS (sn_*), all SECURITY (sec_*), all ENERGY kinds. Not split on purpose: sn_soil (a probe planted in its pot: the probe alone would float, and splitting needs a part the reconstruction test would reject; one gadget), sn_bed_pad and sn_air_desk (a single device each).

## Bathroom

| kind id | label | what is baked in (part indices) | plan: new empty kind -> separate items | status |
|---|---|---|---|---|
| dc_towel_rail_120 | Heated towel rail 50 x 120 | blue hand towel (10), cream bath towel (11) | dc_towel_rail_120_empty -> dc_towel_rail_towel_blue, dc_towel_rail_towel_cream (remnants) | done |
| dc_towel_rail_80 | Heated towel rail, short 50 x 80 | blue hand towel (7), cream bath towel (8) | dc_towel_rail_80_empty -> same two towel remnants (shared ids, identical layout) | done |
| dc_towel_ladder | Towel ladder, standing 50 x 35 | blue towel (7), cream towel (8) | dc_towel_ladder_empty -> dc_towel_ladder_towel_blue, dc_towel_ladder_towel_cream | done |

Decisions: integral basins, taps, drains, mixer columns and shower/tub curtains and rails are part of the fixture and stay in the carcass (vanities dc_vanity_*, bt_vanity_sink, tubs, showers). Bath mats do not exist as parts.
Examined and clean (nothing separable): dc_vanity_60, dc_vanity_80, dc_vanity_120, dc_vanity_double_140, dc_vanity_double_180, dc_tub_freestanding_170, dc_tub_freestanding_150, dc_shower_walkin_120, dc_shower_walkin_160, dc_shower_corner_90, dc_shower_corner_100, dc_bidet, dc_hamper_basket, dc_hamper_round (empty, no laundry baked in), dc_mirror_cabinet_60, dc_mirror_cabinet_80, bt_vanity_sink, bt_mirror, bt_wc, bt_shower_tray_curtain, bt_bathtub, bt_corner_cabinet, bt_water_column, bt_washer (appliance, audit only), thermostat_wall. HOME_BATH (catalog-home-bath.utils.ts) not wrapped: no splits needed.

## Outdoor, garden, garage, seasonal

| kind id | label | what is baked in (part indices) | plan: new empty kind -> separate items | status |
|---|---|---|---|---|
| gd_lounge_corner | Lounge corner set 2.6 x 2.6 m | seat cushions 12-16, back cushions 17-21, 3 scatter cushions 22-24 | gd_lounge_corner_empty -> 5 seat, 5 back cushions (3 shapes), 3 scatter cushions | done |
| gd_lounge_sofa_set | Lounge set: sofa, 2 armchairs, table | rug 0, sofa seat/back 9-12, armchair seat/back 21,22,31,32, scatter 33,34, bowl 41, dish 42 | gd_lounge_sofa_set_empty -> rug, cushions, bowl, dish | done |
| gd_daybed_canopy | Daybed with canopy | mattress 7, back cushions 8-10, bolsters 11,12, scatter 13,14 | gd_daybed_canopy_empty -> mattress, 3 back cushions, 2 bolsters, 2 scatter cushions | done |
| gd_daybed_round | Round daybed with canopy hood | mattress 9, cushions 19-21 | gd_daybed_round_empty -> mattress, 3 cushions | done |
| gd_lounger_pair | Sun loungers, pair with side table | seat pads 10,23, back pads 11,24, towels 12,25, glass 29, pot 30 | gd_lounger_pair_empty -> pads, towels, glass, pot | done |
| gd_lounger_rattan_canopy | Rattan lounger with canopy | seat pad 6, back cushion 8, pillow 9 | gd_lounger_rattan_canopy_empty -> pad, cushion, pillow | done |
| gd_egg_chair_stand | Hanging egg chair with stand | seat cushion 9, pillow 10 | gd_egg_chair_stand_empty -> cushion, pillow | done |
| gd_porch_swing_seat | Porch swing seat with stand | seat pad 22, back pad 23, 2 scatter cushions 24,25 | gd_porch_swing_seat_empty -> 4 cushions | done |
| gd_dining_round_4 / gd_dining_rect_6 | Garden dining sets | chair pads 14,24,34,44 / 15,25,35,45,55,65 | *_empty -> chair pads | done |
| gd_dining_bench_6 / gd_dining_bench_8 | Table with benches | runner 16, mustard pots 17-18 / 17-19 | *_empty -> runner, pots | done |
| gd_bistro_set | Bistro set | chair pads 12,22 | gd_bistro_set_empty -> 2 pads | done |
| gd_bar_cart | Bar cart | 5 bottles on top and shelf, 3 glasses, ice bucket 25-26, tray 31 | gd_bar_cart_empty -> bottles, glasses, ice bucket, tray | done |
| gd_outdoor_kitchen_island | Outdoor kitchen island | 2 bar stools 26-33 | gd_outdoor_kitchen_island_empty -> bar stool x2 | done |
| gd_potting_bench_frame | Potting bench with cold frame | 3 potted plants 22-27, seed tray with seedlings 28-31 | gd_potting_bench_frame_empty -> pots, seed tray | done |
| gd_hose_reel_can | Hose reel and watering can | watering can 10-15 | gd_hose_reel_can_empty -> watering can | done |
| gd_bike_stand_3 | Bike stand for 3 bikes | three bicycles 10-43, 44-77, 78-111 | gd_bike_stand_3_empty -> bicycle x3 | done |
| gd_log_store_roof | Log store with roof | stacked logs (all 0.13 x 0.5 cylinders) | gd_log_store_roof_empty -> stack of firewood | done |
| gd_play_mud_kitchen | Mud kitchen | pot 20, pan 21 | *_empty -> pot, pan | done |
| gd_play_sandbox_canopy | Sandbox with canopy | 2 buckets 15,16, spade 17 | *_empty -> buckets, spade | done |
| gd_planter_square_shrub, gd_planter_corten, gd_planter_stepped_cubes, gd_half_barrel, gd_urn_terracotta, gd_pot_tower, gd_hanging_baskets_crook, gd_window_box_hanging | Garden planters | the plants (veg boxes, foliage spheres, flowers) | *_empty (pot and soil) -> plant items | done |
| out_table_set_4 / out_table_set_6 | Outdoor table with chairs | seat pads 12,22,32,42(,52,62) | *_empty -> chair pad x4 / x6 | done |
| out_lounger | Sun lounger | seat pad 10,13-15, back pad 11, pillow 12 | out_lounger_empty -> pads, pillow | done |
| out_hammock | Hammock with stand | pillow 11 | out_hammock_empty -> pillow | done |
| out_dog_kennel | Dog kennel | dog bowl 12-13 | out_dog_kennel_empty -> bowl | done |
| out_sandpit | Sandpit | bucket 8-9, spade 10,12 | out_sandpit_empty -> bucket, spade | done |
| out_clothes_rotary / out_clothes_line | Clothes dryer / line | hung washing with pegs | *_empty -> washing items | done |
| out_greenhouse | Greenhouse | 6 seedling trays with plants 48-53,57-62, potted tomato 54-56 | out_greenhouse_empty -> seedling trays, potted plant | done |
| out_raised_bed_large / out_raised_bed_small | Raised beds | lettuce and staked tomatoes with labels | *_empty (soil and frame) -> lettuce, tomato | done |
| out_compost_bin, out_pot_round, out_trough | Compost bin, pot, trough | compost heap 0-1, plant 2, plants 2 | *_empty -> heap / plant | done |
| out_gazebo | Gazebo | hanging lantern 44-45 (takes light and entity) | out_gazebo_empty -> lantern | done |
| out_pergola | Pergola | 2 climbing vines | out_pergola_empty -> vines | done |
| out_bin_store | Bin store | 3 wheelie bins 4-39 | out_bin_store_empty -> bins green, black, blue | done |
| patio_table | Patio table | candle lantern 7,8,15, plate 9, cup 10 | patio_table_empty -> 3 items | done |
| patio_chair, bench | Patio chair, garden bench | seat pad (+stitching), bench back cushion 15 | *_empty -> pads, cushion | done |
| planter, wheelbarrow, bird_bath | Planter, wheelbarrow, bird bath | plants 4-10,17-19; load 6-7; bird 5,6,8,9 | *_empty -> plants / load / bird | done |
| gar_workbench | Workbench with vice | drill 8-10,20, toolbox 11-12, hammer 13-14 | gar_workbench_empty -> 3 tools | done |
| gar_tool_wall | Tool wall panel | 7 hanging tools 1-14 | gar_tool_wall_empty -> tools (stay wall pieces) | done |
| gar_shelf_rack | Metal shelving rack | 3 jars, 5 bins and crates 16-39 | gar_shelf_rack_empty -> jars, bins, crates | done |
| gar_ceiling_rack | Overhead storage rack | 3 bins, crate 8-17 | gar_ceiling_rack_empty -> bins, crate | done |
| sz_xm_stockings | Mantel shelf with three stockings | 3 stockings, pine garland 14-33, 2 candles 34-35 | sz_xm_stockings_empty -> stockings, garland, candles | done |

Left as is (object is the point or attached trim): decorated trees sz_xm_tree_* (ornaments and lights are part of the decorated tree; no tree has gifts baked in, gifts are sz_xm_gifts_*), garlands, wreaths, light strings, figures, advent calendar, gingerbread, nativity, snow globe, poinsettia, bowls of baubles/candy/eggs, cornucopia, birthday cake (candles), other holiday items. Clean singles: trees, bushes, hedges, vegetation (veg_*, out_tree_*, out_bush_*), flower beds, paving, lawn, stepping stones, rocks, fences, gates, pools, hot tubs, sheds, parasols, swing sets, trampoline, playhouse (window box is attached trim), play structures, fire pit (logs and flames are the fire), fountains, well, grills (kettle, gas, smoker, picnic table: no loose objects), pizza oven, fire table, garden lights and LED strips (gd_*), statues, water features, pond, railings, bike hooks, ev chargers (cable is permanently attached), charging cables, cars (car_*), motorbike, scooter, bicycles, trailer, caravan, tyre rack, garage cabinet, tool chest, compressor, ladder, wheelie bins, mailboxes, house numbers, stairs (catalog-stairs.utils.ts: audit only, single structures).

## Library of standalone items (new, `it_*`, all offered in the drawer, all placeable at any height and rotation)

- **Soft** (157 kinds): soft furnishings: scatter, euro, lumbar, round and bed pillows (leaning and lying), seat pads, duvets in five widths, sheets, runners, throws, quilts, towels, robes, slippers, teddy bears and bunnies. Per-item list: `src/features/catalog/domain/catalog-items-soft*.utils.ts`.
- **Decor** (145 kinds): decorations and small objects: books (single, rows, stacks, open), notebooks, magazines, board games, picture frames, ornaments, bowls, trays, candles and holders, vases with and without stems, clocks, tissue boxes, jewellery boxes, terrariums, baskets, toys, bath and kitchen counter accessories. Per-item list: `src/features/catalog/domain/catalog-items-decor*.utils.ts`.
- **Tech** (83 kinds): electronics and desk gadgets: monitors (24 to 49 inch, arms, dual stands), laptops, tablets, phones on stands, keyboards, mice, mats, webcams, microphones, headphones, desk speakers, bookshelf and tower speakers, subwoofers, hi-fi, turntable, PC towers with RGB fans, mini PCs, network gear, UPS, TVs 32 to 75 inch with table feet, projectors, game controllers, VR headset, e-reader, photo frame, smart display. Per-item list: `src/features/catalog/domain/catalog-items-tech*.utils.ts`.
- **Printers** (43 kinds): 3D printers (bed-slinger family, open frame, CoreXY Voron and enclosed consumer types, tool changer, large format, delta, resin and wash and cure), AMS, spool holder, filament dry box, filament spools in seven colours (single and stack of three), printed objects. Per-item list: `src/features/catalog/domain/catalog-items-printers*.utils.ts`.

Total: 428 library items.
