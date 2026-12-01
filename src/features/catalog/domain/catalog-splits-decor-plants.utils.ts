import type { SplitSpec } from './catalog-split-kit.utils';

// Plants on a stand in catalog-plants.utils.ts: the wooden stand (parts 0-3) stays, the pot with soil and foliage (4-6) is the plant.
// A plant in its own pot is one object and stays as it is.
export const PLANT_SPLITS: SplitSpec[] = [
  {
    kind: 'pl_boston_fern_stand',
    carcass: {
      kind: 'pl_boston_fern_stand_empty',
      label: 'Plant stand, wood 40 cm',
      tags: 'plant stand',
    },
    lift: [
      {
        kind: 'pl_boston_fern_stand_plant',
        label: 'Boston fern in a cream pot',
        parts: [4, 5, 6],
        tags: 'boston fern potted plant',
      },
    ],
  },
  {
    kind: 'pl_pothos_stand_85',
    carcass: {
      kind: 'pl_pothos_stand_85_empty',
      label: 'Plant stand, wood 40 cm, small',
      tags: 'plant stand',
    },
    lift: [
      {
        kind: 'pl_pothos_stand_85_plant',
        label: 'Pothos in a white pot',
        parts: [4, 5, 6],
        tags: 'pothos trailing potted plant',
      },
    ],
  },
];
