'use client';
import { useEffect, useRef } from 'react';
import { defaultLight, scaleLight } from '@/features/catalog/domain/light-model-role.utils';
import type { LightSpec } from '@/features/catalog/domain/light-spec.model';
import { defaultGlowKeys } from '@/features/models/domain/light-glow.utils';
import type { GlowCandidate } from '@/features/models/domain/model-tint-apply.utils';
import LightModelFields from './light-model-fields';

type Dims = { w: number; d: number; h: number };

/**
 * "This model is a light" on the import form and the model editor: ticked, the model gets a light (type, where it sits, colour, brightness) and the materials that glow, and
 * behaves like a lamp once linked to a Home Assistant light. `value` null = not a light. The light moves with the model when its size is changed here.
 */
export default function ModelImportLight({
  value,
  glow,
  dims,
  materials,
  onChange,
}: {
  value: LightSpec | null;
  glow: string[];
  dims: Dims;
  materials: readonly GlowCandidate[] | null;
  onChange: (light: LightSpec | null, glow: string[]) => void;
}) {
  const was = useRef(dims);
  useEffect(() => {
    const from = was.current;
    was.current = dims;
    if (value && (from.w !== dims.w || from.d !== dims.d || from.h !== dims.h))
      onChange(scaleLight(value, from, dims), glow);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a change of size moves the light
  }, [dims]);
  return (
    <div className="field" role="group" aria-label="Light">
      <label className="pi-check">
        <input
          type="checkbox"
          checked={!!value}
          onChange={(e) =>
            e.target.checked
              ? onChange(defaultLight('floor', dims.h), defaultGlowKeys(materials ?? []))
              : onChange(null, [])
          }
        />{' '}
        This model is a light
      </label>
      {value && (
        <LightModelFields
          light={value}
          glow={glow}
          dims={dims}
          materials={materials}
          onChange={onChange}
        />
      )}
    </div>
  );
}
