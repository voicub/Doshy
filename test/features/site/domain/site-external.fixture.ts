import { makeSiteBuilding } from '@test/features/site/domain/site-data.fixture';
import type { OvertureAnswer, TerrainAnswer } from '@/features/site/domain/site-external.utils';

/** A valid detailed ground answer: a flat 3 x 3 grid. */
export function makeTerrainAnswer(overrides: Partial<TerrainAnswer> = {}): TerrainAnswer {
  return {
    terrain: { n: 3, step: 20, h: new Array<number>(9).fill(0), base: 520, src: 'aws' },
    zoom: 14,
    tiles: 4,
    attribution: 'Terrain Tiles: AWS',
    ...overrides,
  };
}

/** A valid Overture answer with one building. */
export function makeOvertureAnswer(overrides: Partial<OvertureAnswer> = {}): OvertureAnswer {
  return {
    release: '2025-01-01.0',
    buildings: [makeSiteBuilding({ id: 'o1', from: 'overture' })],
    tiles: 2,
    failed: 0,
    withHeight: 1,
    attribution: 'Buildings: Overture Maps',
    ...overrides,
  };
}
