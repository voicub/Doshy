'use client';
import { useCustom } from '@/features/catalog/application/custom.store';
import { useGlowMaterials } from '@/features/catalog/application/use-glow-materials';
import { cleanPiece } from '@/features/catalog/domain/custom-catalog.utils';
import type { LightSpec } from '@/features/catalog/domain/light-spec.model';
import MonoLabel from '@/core/components/ui/mono-label';
import type { Item } from '@/features/plans/domain/plan.model';
import ModelImportLight from './model-import-light';

/**
 * The "Light" section of the inspector for a placed piece made from a model: make it a light, or change the light it is (type, where the light is inside the model, colour,
 * brightness, which materials glow). The light belongs to the piece in My pieces, so a change applies to every copy of it in the plan. Nothing for catalog pieces and curtains.
 */
export default function LightModelSection({ item }: { item: Item }) {
  const piece = useCustom((s) => s.pieces.find((p) => p.kind === item.kind));
  const materials = useGlowMaterials(piece?.model?.id);
  if (!piece?.model || piece.cloth) return null;
  const light = piece.light?.role ? piece.light : null;
  const save = (next: LightSpec | null, glow: string[]) => {
    const made = cleanPiece({
      ...piece,
      light: next ?? (piece.light?.role ? undefined : piece.light),
      glow: next ? glow : undefined,
      wall: next?.role === 'wall' ? true : piece.light?.role === 'wall' ? undefined : piece.wall,
    });
    if (made) useCustom.getState().update(made);
  };
  return (
    <div className="field">
      <MonoLabel>Light</MonoLabel>
      <ModelImportLight
        value={light}
        glow={piece.glow ?? []}
        dims={piece}
        materials={materials}
        onChange={save}
      />
      {light && (
        <small className="field-note">
          This changes every copy of this piece. Link the light in Link mode; the glow and the point
          light follow it.
        </small>
      )}
    </div>
  );
}
