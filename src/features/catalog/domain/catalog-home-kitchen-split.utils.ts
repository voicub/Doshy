import type { Def, Part } from './catalog.utils';
import { applySplits, type SplitSpec } from './catalog-split-kit.utils';
import { b, BLACK_METAL, MATT } from './parts-kit.utils';

// "Separate parts" recipes for the graphite kitchen composites (catalog-home-kitchen.utils.ts): the legacy kinds keep their exact parts, the carcasses are
// empty and every appliance, sink, hood and gadget becomes its own item that can stand on any counter. The part indices below are asserted by the test
// (legacy part counts), so a change to the legacy parts is caught there.

const BASEC = '#44464b'; // same front colour as the base cabinets
const NICHE = '#0d0e10';

/** Gas hob: the glass plate and its four burners. */
const HOB = Array.from({ length: 13 }, (_, i) => i + 3);
const OVEN_FRONT = Array.from({ length: 12 }, (_, i) => i + 18);
const SINK_AND_TAP = Array.from({ length: 12 }, (_, i) => i + 14);
const DISH_RACK = Array.from({ length: 11 }, (_, i) => i + 26);
const FRIDGE_MAGNETS = Array.from({ length: 18 }, (_, i) => i + 8);
const HOOD = Array.from({ length: 7 }, (_, i) => i + 3);

export const KITCHEN_SPLITS: SplitSpec[] = [
  {
    kind: 'kt_hob_oven',
    carcass: {
      kind: 'kt_base_oven_housing',
      label: 'Graphite base with oven niche and drawer',
      tags: 'base cabinet oven niche housing built-in drawer kitchen',
    },
    lift: [
      {
        kind: 'kt_hob_gas_black_4',
        label: '4-burner black glass gas hob',
        cat: 'Appliances',
        tags: 'stove cooktop hob burner gas',
        parts: HOB,
        offer: true,
      },
      {
        kind: 'kt_oven_front_black',
        label: 'Black oven front panel',
        tags: 'oven front door control panel',
        parts: OVEN_FRONT,
      },
    ],
  },
  {
    kind: 'kt_sink_unit',
    carcass: {
      kind: 'kt_base_sink_empty',
      label: 'Graphite sink base unit, plain worktop',
      tags: 'base cabinet sink unit drawers door towel rail kitchen',
    },
    lift: [
      {
        kind: 'kt_sink_granite_tap',
        label: 'Black granite sink with gooseneck tap',
        tags: 'sink faucet tap basin kitchen',
        parts: SINK_AND_TAP,
        offer: true,
      },
      {
        kind: 'kt_dish_rack_black',
        label: 'Black dish rack with cutlery holder',
        tags: 'dish rack drainer cutlery holder kitchen',
        parts: DISH_RACK,
        offer: true,
      },
    ],
  },
  {
    kind: 'kt_wall_unit_hood',
    // the cabinet differs from kt_wall_unit by 1 cm in height and 2 cm in position, so it gets its own carcass
    carcass: {
      kind: 'kt_wall_unit_slim',
      label: 'Graphite wall cabinet, slim',
      tags: 'wall cabinet cupboard kitchen',
    },
    lift: [
      {
        kind: 'kt_hood_slim_black',
        label: 'Slim black extractor hood',
        cat: 'Appliances',
        tags: 'hood extractor cooker fan kitchen',
        parts: HOOD,
        offer: true,
      },
    ],
  },
  {
    kind: 'kt_fridge_steel',
    carcass: {
      kind: 'kt_fridge_steel_plain',
      label: 'Stainless fridge-freezer',
      tags: 'fridge freezer refrigerator steel kitchen',
    },
    lift: [
      {
        kind: 'kt_fridge_magnets',
        label: 'Fridge planner board with magnets',
        cat: 'Decor',
        tags: 'magnets planner board notes fridge door',
        parts: FRIDGE_MAGNETS,
        offer: true,
      },
    ],
  },
];

/** Plinth, body, worktop, the drawer under the niche and its gap seams, taken from the legacy hob-and-oven unit, plus an empty niche sized for ap_oven_built_in. */
function ovenHousing(legacy: Def): Def {
  const keep = [0, 1, 2, 16, 17, 30, 31].map((i) => legacy.parts[i]);
  const frame = { ...MATT, bevel: 0.004, m: true as const };
  const niche: Part[] = [
    b(0, 0.545, 0.2755, 0.58, 0.61, 0.011, NICHE, { ...MATT, bevel: 0 }), // recessed dark opening
    b(0, 0.243, 0.28, 0.58, 0.006, 0.02, '#2a2b2e', { ...BLACK_METAL, bevel: 0.002 }), // sill
    b(0, 0.86, 0.28, 0.6, 0.02, 0.02, BASEC, frame), // lintel
    ...[-1, 1].map((s) => b(s * 0.295, 0.545, 0.28, 0.01, 0.61, 0.02, BASEC, frame)), // jambs
  ];
  const { splitInto: _s, legacy: _l, ...rest } = legacy;
  return {
    ...rest,
    label: 'Graphite base with oven niche and drawer',
    h: 0.92,
    parts: [...keep, ...niche],
    tags: 'base cabinet oven niche housing built-in drawer kitchen',
  };
}

/** The kitchen record with the composites marked legacy and their empty carcasses and separate items added. */
export function splitKitchen(base: Record<string, Def>): Record<string, Def> {
  const out = applySplits(base, KITCHEN_SPLITS);
  // the oven front is a one-off that only exists to keep old plans looking the same: it must not float onto counters
  const { perch: _p, ...ovenFront } = out.kt_oven_front_black;
  return {
    ...out,
    kt_base_oven_housing: ovenHousing(base.kt_hob_oven),
    kt_oven_front_black: ovenFront,
  };
}
