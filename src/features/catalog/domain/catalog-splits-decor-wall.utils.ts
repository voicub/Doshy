import type { SplitSpec } from './catalog-split-kit.utils';

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

// Picture rows in decor/walls.utils.ts: every frame (outer frame, mat, art and trims) is one object; the first frame stays in the "_empty" kind.
export const WALL_SPLITS: SplitSpec[] = [
  {
    kind: 'dc_gallery_3',
    carcass: {
      kind: 'dc_gallery_3_empty',
      label: 'Framed picture, black, abstract',
      tags: 'picture frame art',
    },
    lift: [
      { kind: 'dc_gallery_3_white', label: 'Framed picture, white, circles', parts: range(10, 19) },
      { kind: 'dc_gallery_3_wood', label: 'Framed picture, oak, leaf', parts: range(20, 35) },
    ],
  },
  {
    kind: 'dc_gallery_6',
    carcass: {
      kind: 'dc_gallery_6_empty',
      label: 'Framed picture, black, landscape',
      tags: 'picture frame art',
    },
    lift: [
      { kind: 'dc_gallery_6_white', label: 'Framed picture, white, circles', parts: range(11, 20) },
      { kind: 'dc_gallery_6_oak', label: 'Framed picture, oak, abstract', parts: range(21, 30) },
      { kind: 'dc_gallery_6_leaf', label: 'Framed picture, white, leaf', parts: range(31, 46) },
      {
        kind: 'dc_gallery_6_walnut',
        label: 'Framed picture, walnut, circles',
        parts: range(47, 56),
      },
      { kind: 'dc_gallery_6_wide', label: 'Framed picture, black, wide', parts: range(57, 66) },
    ],
  },
];
