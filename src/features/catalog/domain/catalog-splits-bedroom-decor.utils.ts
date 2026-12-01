import type { Def } from './catalog.utils';
import type { Lift, SplitSpec } from './catalog-split-kit.utils';

// Bedding and clothes baked into the parametric beds, cribs and wardrobes of decor/bedroom.utils.ts. The mattress stays in the carcass: it is part of the bed.

const SOFT = 'bedding';

/** The `bed()` generator always ends its list with welt, throw, duvet seam: the throw is the second to last part, the duvet seam the last. Pillows are the parts tilted by -0.1 rad. */
const generatedBed = (kind: string, name: string): SplitSpec => ({
  kind,
  carcass: { kind: `${kind}_empty`, label: `${name}, empty`, tags: 'bed frame mattress' },
  lift: (d: Def): Lift[] => {
    const pillows = d.parts.flatMap((p, i) => (p.r?.[0] === -0.1 && p.p[1] === 0.5 ? [i] : []));
    const n = d.parts.length;
    return [
      {
        kind: `${kind}_duvet`,
        label: `Duvet with folded top, ${name}`,
        parts: [6, 7, n - 1],
        tags: SOFT,
      },
      ...pillows.map((i, k): Lift => ({
        kind: `${kind}_pillow${k ? '_b' : ''}`,
        label: `Pillow, ${name}`,
        parts: [i],
        tags: 'pillow cushion',
      })),
      { kind: `${kind}_throw`, label: `Throw, ${name}`, parts: [n - 2], tags: 'throw blanket' },
    ];
  },
});

const bedding = (kind: string, label: string, carcassLabel: string, lift: Lift[]): SplitSpec => ({
  kind,
  carcass: { kind: `${kind}_empty`, label: carcassLabel, tags: label },
  lift,
});

export const DECOR_BEDROOM_SPLITS: SplitSpec[] = [
  generatedBed('dc_bed_single_90', 'Single bed 90 x 200'),
  generatedBed('dc_bed_single_120', 'Small double bed 120 x 200'),
  generatedBed('dc_bed_double_140', 'Double bed 140 x 200'),
  generatedBed('dc_bed_queen_160', 'Queen bed 160 x 200'),
  generatedBed('dc_bed_king_180', 'King bed 180 x 200'),
  generatedBed('dc_bed_king_200', 'Super king bed 200 x 200'),
  bedding('dc_bed_kid', 'bed frame mattress kids', 'Kids bed with rails, empty', [
    { kind: 'dc_bed_kid_blanket', label: 'Kids blanket, yellow', parts: [2], tags: 'blanket' },
    { kind: 'dc_bed_kid_pillow', label: 'Kids pillow', parts: [3], tags: 'pillow cushion' },
  ]),
  bedding('dc_bed_bunk', 'bed frame mattress bunk', 'Bunk bed, empty', [
    { kind: 'dc_bed_bunk_blanket_low', label: 'Bunk blanket, yellow', parts: [6] },
    { kind: 'dc_bed_bunk_pillow', label: 'Bunk pillow', parts: [7] },
    { kind: 'dc_bed_bunk_blanket_high', label: 'Bunk blanket, blue', parts: [10] },
    { kind: 'dc_bed_bunk_pillow', label: 'Bunk pillow', parts: [11] },
  ]),
  bedding('dc_bed_canopy', 'bed frame mattress canopy', 'Canopy bed 160 x 200, empty', [
    { kind: 'dc_bed_canopy_duvet', label: 'Duvet, sand', parts: [2] },
    { kind: 'dc_bed_canopy_pillow', label: 'Pillow, white', parts: [3] },
    { kind: 'dc_bed_canopy_pillow', label: 'Pillow, white', parts: [4] },
    { kind: 'dc_bed_canopy_bolster', label: 'Bolster, sand', parts: [22] },
  ]),
  bedding('dc_bed_day', 'daybed sofa bed', 'Daybed, empty', [
    { kind: 'dc_bed_day_cushion_sage', label: 'Cushion, pale sage', parts: [23] },
    { kind: 'dc_bed_day_cushion_green', label: 'Cushion, sage', parts: [24] },
    { kind: 'dc_bed_day_cushion_ochre', label: 'Cushion, ochre', parts: [25] },
  ]),
  bedding('dc_crib', 'crib cot baby cradle', 'Baby crib, empty', [
    { kind: 'dc_crib_blanket', label: 'Baby blanket, light blue', parts: [6], tags: 'blanket' },
    { kind: 'dc_crib_pillow', label: 'Baby pillow', parts: [7], tags: 'pillow' },
  ]),
  bedding('dc_wardrobe_walkin', 'walk-in closet dressing room', 'Walk-in closet, empty', [
    {
      kind: 'dc_wardrobe_walkin_coats',
      label: 'Hanging garments on hangers',
      parts: (_p, i) => (i >= 14 && i <= 21) || (i >= 32 && i <= 39),
      tags: 'clothes coats shirts',
    },
    {
      kind: 'dc_wardrobe_walkin_tops',
      label: 'Hanging garments, short',
      parts: (_p, i) => i >= 22 && i <= 28,
      tags: 'clothes shirts',
    },
    { kind: 'dc_wardrobe_walkin_shoebox', label: 'Shoe box', parts: [29] },
    { kind: 'dc_wardrobe_walkin_shoebox', label: 'Shoe box', parts: [30] },
    { kind: 'dc_wardrobe_walkin_bag', label: 'Storage bag, round', parts: [31] },
  ]),
];
