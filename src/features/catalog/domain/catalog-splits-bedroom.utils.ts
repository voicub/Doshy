import type { SplitSpec } from './catalog-split-kit.utils';
import { DECOR_BEDROOM_SPLITS } from './catalog-splits-bedroom-decor.utils';

// Composite bedroom pieces and what they are made of. Part indices refer to the `parts` of the legacy kind in catalog-home-bedroom.utils.ts.
export const HOME_BEDROOM_SPLITS: SplitSpec[] = [
  {
    kind: 'bd_bed',
    carcass: {
      kind: 'bd_bed_empty',
      label: 'Bed 160x200 white frame, empty',
      tags: 'bed frame mattress',
    },
    lift: [
      { kind: 'bd_bed_pillow', label: 'Pillow, grey 60 x 30', parts: [8], tags: 'pillow cushion' },
      { kind: 'bd_bed_pillow', label: 'Pillow, grey 60 x 30', parts: [9] },
      { kind: 'bd_bed_pillow_back', label: 'Pillow, pale grey 55 x 26', parts: [17] },
      { kind: 'bd_bed_pillow_back', label: 'Pillow, pale grey 55 x 26', parts: [18] },
      { kind: 'bd_bed_cushion', label: 'Lumbar cushion, camel', parts: [19] },
      { kind: 'bd_bed_blanket_grey', label: 'Blanket, grey, with duvet fold', parts: [5, 11] },
      { kind: 'bd_bed_throw_camel', label: 'Throw, camel with sherpa band', parts: [6, 7, 12] },
      { kind: 'bd_bed_blanket_dark', label: 'Folded blanket, dark', parts: [10] },
    ],
  },
];

/** The home pieces and the parametric decor ones; each record applies its own half, the aggregate takes both. */
export const BEDROOM_SPLITS: SplitSpec[] = [...HOME_BEDROOM_SPLITS, ...DECOR_BEDROOM_SPLITS];
