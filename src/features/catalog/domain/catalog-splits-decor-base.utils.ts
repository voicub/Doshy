import type { SplitSpec } from './catalog-split-kit.utils';

// Wall decor in catalog-base-decor.utils.ts. Part indices refer to the legacy kind's `parts`.
export const BASE_DECOR_SPLITS: SplitSpec[] = [
  {
    kind: 'wall_art',
    carcass: {
      kind: 'wall_art_empty',
      label: 'Framed picture, dark wood, large',
      tags: 'picture frame art',
    },
    lift: [
      { kind: 'wall_art_square', label: 'Framed picture, oak, circle', parts: [4, 5, 6] },
      { kind: 'wall_art_green', label: 'Framed picture, dark wood, green', parts: [7, 8, 9] },
    ],
  },
  {
    kind: 'wall_shelf',
    carcass: { kind: 'wall_shelf_empty', label: 'Wall shelf, empty', tags: 'shelf' },
    lift: [
      { kind: 'wall_shelf_books', label: 'Books, five', parts: [3, 4, 5, 6, 7] },
      { kind: 'wall_shelf_plant', label: 'Small plant in a white pot', parts: [8, 9] },
      { kind: 'wall_shelf_pot', label: 'Small pot, terracotta', parts: [10] },
    ],
  },
];
