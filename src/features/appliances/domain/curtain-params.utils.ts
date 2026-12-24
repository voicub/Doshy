type Params = Record<string, number | string | boolean>;

/** The three `item.params` a real-model curtain keeps (src/features/models/domain/cloth.model.ts). */
export type ClothKey = 'curtainRole' | 'curtainGather' | 'clothHang';

/**
 * `params` with one cloth setting changed: a value equal to the piece's own (`own`, undefined = nothing to match) is removed so nothing redundant is stored.
 * Returns undefined when no params are left (an item without options keeps none).
 */
export function withClothParam(
  params: Params | undefined,
  key: ClothKey,
  value: number | string | undefined,
  own?: number | string,
): Params | undefined {
  const { [key]: _gone, ...rest } = params ?? {};
  const next = value === undefined || value === own ? rest : { ...rest, [key]: value };
  return Object.keys(next).length ? next : undefined;
}
