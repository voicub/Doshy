'use client';
import { useState } from 'react';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { useModelMaterials } from '@/features/plan-editor/application/use-model-materials';
import { useSurfaceEdit } from '@/features/plan-editor/application/use-surface-edit';
import { cleanLevel, surfaceFor } from '@/features/models/domain/model-surface.utils';
import { hintOf, resolveLook } from '@/features/polyhaven/domain/material-presets.utils';
import type { Item } from '@/features/plans/domain/plan.model';
import { Group } from './inspector-shared';
import SurfaceSliders from './surface-sliders';
import './model-colours.css';

const MID = 0.5; // where a slider rests for a model that has not been read yet
/**
 * "Surface" of a catalog piece that has a part taking its colour: glossiness and metal for those parts (`Item.surface`, read by the catalog part materials).
 * Without a choice the sliders rest at the finish the catalog gives its main material (the Balanced look).
 */
export function PieceSurface({ item }: { item: Item }) {
  const edit = useSurfaceEdit(item);
  const surface = item.surface;
  const def = CATALOG[item.kind];
  const part = def?.parts.find((p) => p.m);
  const own =
    part && resolveLook(part, { pbr: 'standard', textures: 1, hint: hintOf(def.label, def.cat) });
  return (
    <Group label="Surface" className="ins-surface">
      <SurfaceSliders
        rough={surface?.rough ?? cleanLevel(own?.rough) ?? MID}
        metal={surface?.metal ?? cleanLevel(own?.metal) ?? 0}
        set={edit.all}
        drag={edit.drag}
      />
      {surface && (
        <div className="sf-actions">
          <button type="button" className="btn" onClick={edit.clear}>
            Reset surface
          </button>
        </div>
      )}
    </Group>
  );
}

/**
 * "Surface" of a placed imported model: how glossy and how metallic it looks, for the whole model and (under "Each material") for one material at a time.
 * Kept on this placed piece only (`Item.surface`); the piece in My pieces keeps its own finish. A material with a roughness or metalness picture multiplies it.
 * Drawn by src/features/scene3d/presentation/use-model-tint.ts. The material list is read from the model only once it is opened.
 */
export default function ModelSurface({ item }: { item: Item }) {
  const def = CATALOG[item.kind];
  const modelId = def?.model && !def.model.missing ? def.model.id : undefined;
  const [open, setOpen] = useState(false);
  const rows = useModelMaterials(modelId);
  const edit = useSurfaceEdit(item);
  if (!modelId) return null;

  const surface = item.surface;
  const finish = rows?.filter((r) => r.rough !== undefined && r.metal !== undefined);
  const first = finish?.[0];
  return (
    <Group label="Surface" className="ins-surface">
      <p className="hint">
        Make the whole model glossier or more metallic, or open Each material to change one. Colours
        and textures still apply.
      </p>
      <SurfaceSliders
        rough={surface?.rough ?? first?.rough ?? MID}
        metal={surface?.metal ?? first?.metal ?? 0}
        set={edit.all}
        drag={edit.drag}
      />
      {!!finish?.length && (
        <details className="sf-more" onToggle={(e) => setOpen(e.currentTarget.open)}>
          <summary>Each material</summary>
          {open && (
            <ul className="sf-list">
              {finish.map((r) => {
                const own = surfaceFor(surface, r.key);
                return (
                  <li key={r.key} className="sf-material">
                    <span className="mc-name">{r.key}</span>
                    <SurfaceSliders
                      name={r.key}
                      rough={own?.rough ?? r.rough ?? MID}
                      metal={own?.metal ?? r.metal ?? 0}
                      set={(p) => edit.material(r.key, p)}
                      drag={edit.drag}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </details>
      )}
      {surface && (
        <div className="sf-actions">
          <button type="button" className="btn" onClick={edit.clear}>
            Reset surface
          </button>
        </div>
      )}
    </Group>
  );
}
