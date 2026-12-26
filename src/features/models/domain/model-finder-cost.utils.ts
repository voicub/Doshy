import { formatBytes, formatCount, importTargets } from './model-budget.utils';
import type { ImportDetail } from './model-finder.model';
import type { ModelHit } from './model-source.model';

/** A piece is "Light" when, once imported at the chosen detail, it stays under both of these (one sofa of a plan of many models: see `TIER_MODEL_BUDGET`). */
const LIGHT_TRIANGLES = 12_000;
const LIGHT_TEXTURE_BYTES = 24 * 1024 * 1024;

/** GPU memory of one picture: width x height x 4 bytes x 4/3 for the smaller copies (mipmaps). Pictures are measured by their longest side, so this is an upper estimate. */
const pictureBytes = (side: number) => Math.round((side * side * 16) / 3);

export type ImportCost = {
  level: 'light' | 'heavy';
  /** "Light" or "Heavy". */
  label: string;
  /** The numbers behind it, for the chip's tooltip and a screen reader. */
  text: string;
};

/** What the model costs the dashboard after it is imported at `detail`: triangles are capped by the preset, pictures are shrunk to its side (never enlarged). */
export function importCost(
  hit: Pick<ModelHit, 'faces' | 'textures' | 'textureMax'>,
  detail: ImportDetail,
): ImportCost {
  const target = importTargets(hit.faces ?? Infinity, detail); // unknown triangles: assume the preset's cap
  const triangles = Math.min(hit.faces ?? Infinity, target.near);
  const measured = hit.textures !== null && hit.textureMax !== null;
  const side = measured ? Math.min(hit.textureMax ?? 0, target.maxTexture) : 0;
  const bytes = measured ? (hit.textures ?? 0) * pictureBytes(side) : 0;
  const heavy = triangles > LIGHT_TRIANGLES || bytes > LIGHT_TEXTURE_BYTES;
  const pictures = measured ? `, ${formatBytes(bytes)} of pictures` : '';
  return {
    level: heavy ? 'heavy' : 'light',
    label: heavy ? 'Heavy' : 'Light',
    text: `After import: about ${formatCount(triangles)} triangles${pictures}`,
  };
}

/** "3 pictures up to 2048 px", "No pictures (plain colours)", null when the library did not say. */
export function pictureNote(hit: Pick<ModelHit, 'textures' | 'textureMax'>): string | null {
  if (hit.textures === null) return null;
  if (hit.textures === 0) return 'No pictures (plain colours)';
  const n = `${hit.textures} ${hit.textures === 1 ? 'picture' : 'pictures'}`;
  return hit.textureMax ? `${n} up to ${hit.textureMax} px` : n;
}
