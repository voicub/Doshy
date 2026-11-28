// Pure geometry for the surroundings ("Site"): ground height, ground grid, neighbour buildings (walls with window rows, roofs by shape), roads, water, trees.
// Everything here works in PLAN axes (x east, z south = plan y, y up, metres): the caller moves site data there with src/features/site/domain/geo.utils.ts `siteToPlan` first.
// No DOM and no rendering: arrays in, arrays out, so the node tests cover it. This is the one entry module; the code lives in the siteMesh* modules beside it.
//
export { hashStr, rngOf as rng } from '@/core/utils/math-util.utils';
export { parseCssColor, type RGB } from './site-mesh-base.utils';
export {
  HOME_BLEND_M,
  HOME_FLAT_M,
  demAt,
  groundFn,
  homeRect,
  insideAny,
  rectDistance,
  terrainBlend,
  terrainGrid,
  type GroundFn,
} from './site-mesh-ground.utils';
export { newBuf, triangulate, type Buf } from './site-mesh-buf.utils';
export {
  eaves,
  isHostBuilding,
  planBuilding,
  planFootprint,
  selectBuildings,
  type PlanBuilding,
} from './site-mesh-plan.utils';
export { orientedBox, roofOf } from './site-mesh-roof.utils';
export {
  CUT_FAR_M,
  CUT_NEAR_M,
  CUT_STRIDE,
  FACE_FROM,
  FACE_TO,
  bearingOf,
  cutFactor,
  cutKeep,
  facingShare,
  rectCentre,
  ringRectDistance,
} from './site-mesh-cut.utils';
export { WINDOW_CELLS, buildBuildings, buildingStyle } from './site-mesh-buildings.utils';
export { addRibbon, buildRoads, buildWater, carveWater } from './site-mesh-world.utils';
export {
  areaTrees,
  pickSpecies,
  planTrees,
  scatterIn,
  thinTrees,
  type PlanTree,
} from './site-mesh-trees.utils';
