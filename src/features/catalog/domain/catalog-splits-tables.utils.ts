import type { SplitSpec } from './catalog-split-kit.utils';

const empty = (legacy: string, label: string, tags: string) => ({
  kind: `${legacy}_empty`,
  label,
  tags,
});

// The two things resting on the lower shelf of the wood coffee tables.
const shelfThings = (id: string) => [
  { kind: `${id}_book`, label: 'Book, mustard hardcover', parts: [8], tags: 'book books' },
  {
    kind: `${id}_magazine`,
    label: 'Magazine, blue',
    parts: [9],
    tags: 'magazine book',
  },
];

export const TABLES_SPLITS: SplitSpec[] = [
  {
    kind: 'dc_coffee_wood_110',
    carcass: empty('dc_coffee_wood_110', 'Coffee table, wood with shelf 110 x 60', 'coffee table'),
    lift: shelfThings('dc_coffee_wood_110'),
  },
  {
    kind: 'dc_coffee_wood_90',
    carcass: empty('dc_coffee_wood_90', 'Coffee table, wood square 90 x 90', 'coffee table'),
    lift: shelfThings('dc_coffee_wood_90'),
  },
  {
    kind: 'dc_dressing_table',
    carcass: empty('dc_dressing_table', 'Dressing table with mirror 100 x 45', 'vanity make up'),
    lift: [
      { kind: 'dc_dressing_table_tray', label: 'Vanity tray, blush', parts: [13], tags: 'tray' },
      {
        kind: 'dc_dressing_table_perfume',
        label: 'Perfume bottle, amber',
        parts: [14],
        tags: 'perfume bottle',
      },
      {
        kind: 'dc_dressing_table_jar',
        label: 'Cream jar, rose with gold lid',
        parts: [15, 16],
        tags: 'jar cream cosmetics',
      },
    ],
  },
];
