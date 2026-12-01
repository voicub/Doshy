import type { SplitSpec } from './catalog-split-kit.utils';

/** The decor made kitchen kinds of decor/kitchen.utils.ts: only the bar cart carries separate things. */
export const KITCHEN_DECOR_SPLITS: SplitSpec[] = [
  {
    kind: 'dc_bar_cart',
    carcass: {
      kind: 'dc_bar_cart_empty',
      label: 'Bar cart, empty 80 x 40',
      tags: 'bar cart trolley',
    },
    lift: [
      {
        kind: 'dc_bar_cart_bottles',
        label: 'Bottles, 3 spirits',
        parts: [12, 13, 14],
        tags: 'bottles spirits drinks',
      },
      {
        kind: 'dc_bar_cart_glasses',
        label: 'Glasses, pair',
        parts: [15, 16],
        tags: 'glasses drinks',
      },
      {
        kind: 'dc_bar_cart_tray',
        label: 'Serving tray, ceramic',
        parts: [17],
        tags: 'tray serving',
      },
      {
        kind: 'dc_bar_cart_vase',
        label: 'Terracotta vase',
        parts: [18],
        tags: 'vase pot terracotta',
      },
    ],
  },
];
