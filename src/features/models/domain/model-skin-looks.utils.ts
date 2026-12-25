import { PBR_TILE_M } from '@/features/polyhaven/domain/materials-pbr.utils';

/** The procedural looks a material can take. `colour` is the base colour a fresh look gets when the material has no colour of its own; `tileM` the metres one tile covers. */
export type SkinLook = {
  id: string;
  label: string;
  kind: SkinLookKind;
  colour: string;
  tileM: number;
};
type SkinLookKind = keyof typeof PBR_TILE_M;
const look = (id: string, label: string, kind: SkinLookKind, colour: string): SkinLook => ({
  id,
  label,
  kind,
  colour,
  tileM: PBR_TILE_M[kind],
});
export const SKIN_LOOKS: readonly SkinLook[] = [
  look('wood', 'Wood', 'wood', '#c9a26b'),
  look('planks', 'Planks', 'woodfloor', '#c8a273'),
  look('fabric', 'Fabric', 'fabric', '#8d9299'),
  look('leather', 'Leather', 'leather', '#6b4a35'),
  look('metal', 'Metal', 'metal', '#b9bdc2'),
  look('stone', 'Stone', 'stone', '#c9c6c0'),
  look('concrete', 'Concrete', 'concrete', '#a9a9a9'),
  look('brick', 'Brick', 'brick', '#a98879'),
  look('tile', 'Tile', 'tile', '#c9ced4'),
  look('carpet', 'Carpet', 'carpet', '#9aa3b2'),
  look('plaster', 'Plaster', 'plaster', '#e6e2da'),
];
export const lookOf = (id: string): SkinLook | undefined => SKIN_LOOKS.find((l) => l.id === id);
