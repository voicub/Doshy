'use client';
import { useState, type CSSProperties } from 'react';
import { CATALOG, FINISHES } from '@/features/catalog/domain/catalog.utils';
import {
  useModelMaterials,
  type MaterialRow,
} from '@/features/plan-editor/application/use-model-materials';
import {
  withTintAll,
  withTintMaterial,
  type ItemTint,
} from '@/features/models/domain/model-tint.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';
import { ColourField } from './material-fields';
import { Group } from './inspector-shared';
import './model-colours.css';

const WHOLE = '';

/** One chip: the material's picture (when it has one) multiplied with its colour, as the 3D view draws it. */
function chipStyle(row: MaterialRow | null, picked: string | undefined): CSSProperties {
  const colour = picked ?? row?.hex ?? '#ffffff';
  return row?.thumb
    ? { backgroundColor: colour, backgroundImage: `url(${row.thumb})` }
    : { backgroundColor: colour };
}

type RowProps = {
  label: string;
  state: string;
  chip: CSSProperties;
  whole?: boolean;
  on: boolean;
  onPick: () => void;
};

function TargetRow({ label, state, chip, whole, on, onPick }: RowProps) {
  return (
    <li>
      <button type="button" className="mc-row" aria-pressed={on} onClick={onPick}>
        <i
          className={whole ? 'mc-chip whole' : 'mc-chip'}
          style={whole ? undefined : chip}
          aria-hidden
        />
        <span className="mc-name">{label}</span>
        <span className="mc-state">{state}</span>
      </button>
    </li>
  );
}

/**
 * "Colours" of a placed imported model (a Sketchfab or glTF piece): the materials the import optimiser left (one mesh each), a colour for each and
 * one for the whole model. A textured material keeps its picture and the colour multiplies it; a plain one takes the colour as its base colour.
 * The choice is kept on this placed piece only (`Item.tint`); the piece in My pieces keeps its own colours. Drawn by src/features/scene3d/presentation/use-model-tint.ts.
 */
export default function ModelColours({ item }: { item: Item }) {
  const def = CATALOG[item.kind];
  const modelId = def?.model && !def.model.missing ? def.model.id : undefined;
  const rows = useModelMaterials(modelId);
  const patch = useStore((s) => s.patch);
  const [target, setTarget] = useState(WHOLE);
  if (!modelId) return null;

  // read the newest tint: a drag in the colour picker writes many times before the next render
  const latest = (): ItemTint | undefined =>
    useStore.getState().plan.items.find((i) => i.id === item.id)?.tint;
  const save = (tint: ItemTint | undefined) => patch('item', item.id, { tint });
  const tint = item.tint;
  const row = rows?.find((r) => r.key === target) ?? null;
  const key = row ? row.key : WHOLE;
  const value = (key === WHOLE ? tint?.all : tint?.materials?.[key]) ?? null;
  const set = (hex: string | null) =>
    save(key === WHOLE ? withTintAll(latest(), hex) : withTintMaterial(latest(), key, hex));
  const stateOf = (hex: string | undefined) => hex ?? 'Original';

  return (
    <Group label="Colours" className="ins-colours">
      <p className="hint">
        Pick a colour for the whole model or for one material. A material with a picture keeps its
        detail and the colour tints it; a plain one takes the colour.
      </p>
      <ul className="mc-list">
        <TargetRow
          whole
          label="Tint whole model"
          state={stateOf(tint?.all)}
          chip={{}}
          on={key === WHOLE}
          onPick={() => setTarget(WHOLE)}
        />
        {rows?.map((r) => (
          <TargetRow
            key={r.key}
            label={r.key}
            state={stateOf(tint?.materials?.[r.key])}
            chip={chipStyle(r, tint?.materials?.[r.key] ?? tint?.all)}
            on={key === r.key}
            onPick={() => setTarget(r.key)}
          />
        ))}
      </ul>
      {!rows && <small className="field-note">Reading the model...</small>}
      <div className="mc-editor">
        <ColourField
          undoable
          lead={FINISHES}
          value={value}
          natural={row?.hex}
          reset="Original"
          onChange={set}
        />
      </div>
      {tint && (
        <div className="mc-actions">
          <button type="button" className="btn" onClick={() => save(undefined)}>
            Reset all colours
          </button>
        </div>
      )}
    </Group>
  );
}
