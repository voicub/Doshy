import type { HallDoorState } from '@/features/plans/domain/plan.model';
import type { Swatch } from '@/features/polyhaven/domain/materials.utils';

/** The named colours the corridor settings offer; any colour can be picked besides. */
export const WALL_SWATCHES: readonly Swatch[] = [
  { name: 'Warm white', c: '#ece7dc' },
  { name: 'Cool white', c: '#e6eaee' },
  { name: 'Sage', c: '#b9c4b0' },
  { name: 'Sand', c: '#d8c9a8' },
  { name: 'Grey', c: '#b5b8bd' },
  { name: 'Blue grey', c: '#8fa0b0' },
  { name: 'Clay', c: '#c98f77' },
];
export const LIGHT_SWATCHES: readonly Swatch[] = [
  { name: 'Warm', c: '#fff0d0' },
  { name: 'Neutral', c: '#f4f6f8' },
  { name: 'Cool', c: '#d7ecff' },
  { name: 'Amber', c: '#ffd08a' },
];
export const DOOR_SWATCHES: readonly Swatch[] = [
  { name: 'Brown', c: '#5b4332' },
  { name: 'Slate', c: '#34414d' },
  { name: 'Grey', c: '#6b6a62' },
  { name: 'Green', c: '#3f5b49' },
  { name: 'Red', c: '#8a3b36' },
  { name: 'Cream', c: '#e8e4dc' },
  { name: 'Navy', c: '#26364f' },
  { name: 'Black', c: '#222428' },
];
export const STAIR_SWATCHES: readonly Swatch[] = [
  { name: 'Steel', c: '#79828c' },
  { name: 'Red', c: '#a33b34' },
  { name: 'Green', c: '#3d6b4f' },
  { name: 'Blue', c: '#3b5a85' },
  { name: 'White', c: '#e8e8e4' },
];

/** Plain names for a door's three states, as the stairwell door and the lift read them. */
export const STATE_NAMES: Record<'stair' | 'lift', Record<HallDoorState, string>> = {
  stair: { auto: 'Opens when you come near', open: 'Held open', closed: 'Locked shut' },
  lift: { auto: 'Opens when you come near', open: 'Held open', closed: 'Out of order' },
};
