import type { SplitSpec } from './catalog-split-kit.utils';

// Appliance composites that bake in a separable object. Left whole on purpose: the wine fridge and cabinet (the bottle bottoms pressed on the glass are the
// display the appliance is bought for, 1.6 cm discs that mean nothing alone), the range cookers and the stand mixer (the hob, ovens and bowl ARE the appliance;
// the standalone hobs and ovens live in catalog-kitchen-*.utils.ts).
export const APPLIANCE_SPLITS: SplitSpec[] = [
  {
    // The oven is only its front (control strip, knobs, door): the tower body behind it is one box, so the lift is hidden, not the offered built-in oven.
    kind: 'ap_oven_tower',
    carcass: {
      kind: 'ap_tall_unit_oven_removed',
      label: 'Tall kitchen unit, oven removed',
      tags: 'tall unit housing oven niche cabinet',
    },
    lift: [
      {
        kind: 'ap_oven_tower_front',
        label: 'Built-in oven front',
        parts: [4, 5, 6, 7, 8, 9, 10, 11, 12],
      },
    ],
  },
  {
    // The lower machine is exactly `ap_washer_front` (same parts), so that kind is the carcass; the upper one has no feet, so it is its own item.
    kind: 'ap_washer_dryer_tower',
    carcass: { kind: 'ap_washer_front', label: 'Washing machine' },
    lift: [
      { kind: 'ap_dryer_stacked', label: 'Tumble dryer, stacked', parts: (p) => p.p[1] > 0.88 },
    ],
  },
  {
    kind: 'ap_ironing_board',
    carcass: {
      kind: 'ap_ironing_board_bare',
      label: 'Ironing board',
      tags: 'ironing board laundry',
    },
    lift: [
      {
        kind: 'ap_iron_steam',
        label: 'Steam iron',
        parts: [10, 11, 12],
        offer: true,
        tags: 'iron steam clothes laundry ironing',
      },
    ],
  },
  {
    kind: 'ap_coffee_espresso',
    carcass: {
      kind: 'ap_coffee_espresso_bare',
      label: 'Espresso machine',
      tags: 'coffee espresso machine',
    },
    lift: [{ kind: 'ap_cup_espresso', label: 'Espresso cup', parts: [8] }],
  },
  {
    kind: 'ap_coffee_pod',
    carcass: {
      kind: 'ap_coffee_pod_bare',
      label: 'Capsule coffee machine',
      tags: 'coffee capsule pod machine',
    },
    lift: [{ kind: 'ap_cup_capsule', label: 'Coffee cup', parts: [5] }],
  },
];
