'use client';
import { useEffect, useMemo, useState } from 'react';
import type { CustomPiece } from '@/features/catalog/domain/custom-catalog.utils';
import { defaultLight, roleFromText } from '@/features/catalog/domain/light-model-role.utils';
import type { LightSpec } from '@/features/catalog/domain/light-spec.model';
import { defaultGlowKeys } from '@/features/models/domain/light-glow.utils';
import {
  listGlowCandidates,
  type GlowCandidate,
} from '@/features/models/domain/model-tint-apply.utils';
import type { Template } from '@/features/models/domain/model-template.model';

/**
 * The light of the model the import form is showing: the piece's own light and glowing materials (when it is a model light), the materials of the parsed model
 * that can glow, and what to write into the piece when the form is saved. `light` null = the model is not a light. With `makeLight` a model that is not a light yet starts
 * as one (a floor lamp, with the materials that look like a shade or a bulb glowing once the model is read).
 */
export function useLightForm(
  piece: CustomPiece | undefined,
  tpl: Template | null,
  makeLight = false,
) {
  const start = !piece?.light?.role && makeLight && piece;
  const [light, setLight] = useState<LightSpec | null>(
    piece?.light?.role
      ? piece.light
      : start
        ? defaultLight(roleFromText(`${start.name} ${start.tags ?? ''}`, !!start.wall), start.h)
        : null,
  );
  const [glow, setGlow] = useState<string[]>(piece?.glow ?? []);
  const materials = useMemo<GlowCandidate[] | null>(
    () => (tpl ? listGlowCandidates(tpl.root) : null),
    [tpl],
  );
  useEffect(() => {
    if (start && materials) setGlow(defaultGlowKeys(materials));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the model's materials are first known
  }, [materials]);
  return {
    light,
    glow,
    materials,
    set: (l: LightSpec | null, g: string[]) => {
      setLight(l);
      setGlow(g);
    },
    /** The light fields of the piece: a model light keeps its light and glow, a model that is no longer one loses them, a piece with a plain light on the side keeps it. */
    fields: (prev?: CustomPiece) => ({
      light: light ?? (prev?.light?.role ? undefined : prev?.light),
      glow: light ? glow : undefined,
    }),
  };
}
