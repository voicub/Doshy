'use client';
import { useState, type CSSProperties } from 'react';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { skinFor, type SkinMaterial } from '@/features/models/domain/model-skin.utils';
import { freshSkin } from '@/features/models/domain/skin-controls.utils';
import {
  useModelMaterials,
  type MaterialRow,
} from '@/features/plan-editor/application/use-model-materials';
import { useSkinEdit, type SkinEdit } from '@/features/plan-editor/application/use-skin-edit';
import {
  useSkinLibrary,
  useSkinSource,
  type SkinLibraryState,
  type SkinSource,
} from '@/features/plan-editor/application/use-skin-library';
import type { Item } from '@/features/plans/domain/plan.model';
import { Group } from './inspector-shared';
import SkinControls from './skin-controls';
import { PolyHavenCredit } from './skin-library';
import SkinPicker from './skin-picker';
import './model-colours.css'; // the rows share the Colours rows' look (`mc-*`)
import './model-textures.css';

/** One chip: the chosen texture's picture, else the material's own picture, over its own colour (multiplied, as the 3D view draws it). */
function chipStyle(row: MaterialRow, source: SkinSource | null): CSSProperties {
  const picture = source && !source.missing ? source.url : row.thumb;
  return picture
    ? { backgroundColor: row.hex, backgroundImage: `url(${picture})` }
    : { backgroundColor: row.hex };
}

type RowProps = {
  row: MaterialRow;
  mat: SkinMaterial | undefined;
  library: SkinLibraryState;
  edit: SkinEdit;
  on: boolean;
  /** Open this row, with the library already showing (the "Choose another" action). */
  onPick: (withLibrary: boolean) => void;
  withLibrary: boolean;
};

function TextureRow({ row, mat, library, edit, on, onPick, withLibrary }: RowProps) {
  const source = useSkinSource(mat?.tex, library);
  const missing = !!mat && !!source?.missing;
  return (
    <li>
      <button type="button" className="mc-row" aria-pressed={on} onClick={() => onPick(false)}>
        <i className="mc-chip" style={chipStyle(row, mat ? source : null)} aria-hidden />
        <span className="mc-name">{row.key}</span>
        <span className="mc-state">{mat ? (source?.name ?? 'Texture') : 'Original'}</span>
      </button>
      {missing && (
        <p className="tx-note" role="status">
          Texture missing: the model keeps its own look.
          <button type="button" className="btn" onClick={() => onPick(true)}>
            Choose another
          </button>
        </p>
      )}
      {on && (
        <div className="tx-editor">
          <SkinPicker
            key={withLibrary ? 'library' : 'plain'}
            library={library}
            current={mat?.tex}
            startOpen={withLibrary}
            onOriginal={() => edit.set(row.key, null)}
            onUse={(tex, scaleM) => edit.set(row.key, freshSkin(tex, row.uv, scaleM))}
          />
          {mat && !missing && (
            <SkinControls
              key={row.key}
              mat={mat}
              uv={row.uv}
              scaleM={source?.scaleM}
              drag={edit.drag}
              onChange={(next) => edit.set(row.key, next)}
              onReset={() => edit.set(row.key, freshSkin(mat.tex, row.uv, source?.scaleM))}
            />
          )}
        </div>
      )}
    </li>
  );
}

/**
 * "Textures" of a placed imported model: the same rows as Colours, and for the chosen material a picture from the library (Poly Haven, floor photos, earlier uploads,
 * material looks) or one the owner uploads, with its repeat, turn, position and mapping. The choice is kept on this placed piece only (`Item.skin`); the piece in
 * My pieces keeps its own pictures. The colour of Colours still tints the texture. Drawn by src/features/scene3d (the model mesh). Collapsed by default: nothing is
 * read from the model or the server until it is opened.
 */
export default function ModelTextures({ item }: { item: Item }) {
  const def = CATALOG[item.kind];
  const modelId = def?.model && !def.model.missing ? def.model.id : undefined;
  const [open, setOpen] = useState(false);
  const rows = useModelMaterials(open ? modelId : undefined);
  const library = useSkinLibrary(open && !!modelId);
  const edit = useSkinEdit(item);
  const [target, setTarget] = useState<{ key: string; withLibrary: boolean } | null>(null);
  if (!modelId) return null;

  const wearing = Object.values(item.skin?.materials ?? {});
  const usesPolyHaven = wearing.some((m) => m.tex.startsWith('mat:'));

  return (
    <Group label="Textures" className="ins-textures">
      <details className="tx" onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary>
          {wearing.length
            ? `${wearing.length} material${wearing.length === 1 ? '' : 's'} textured`
            : 'Change textures'}
        </summary>
        {open && (
          <div className="tx-body">
            <p className="hint">
              Choose a material, then a picture for it: from your library, Poly Haven or one of your
              own. The colour from Colours still tints it.
            </p>
            {!rows && <small className="field-note">Reading the model...</small>}
            {rows?.length === 0 && (
              <small className="field-note">This model has no materials to change.</small>
            )}
            <ul className="mc-list">
              {rows?.map((r) => (
                <TextureRow
                  key={r.key}
                  row={r}
                  mat={skinFor(item.skin, r.key)}
                  library={library}
                  edit={edit}
                  on={target?.key === r.key}
                  withLibrary={target?.key === r.key && target.withLibrary}
                  onPick={(withLibrary) => setTarget({ key: r.key, withLibrary })}
                />
              ))}
            </ul>
            {usesPolyHaven && <PolyHavenCredit />}
            {wearing.length > 0 && (
              <div className="mc-actions">
                <button type="button" className="btn" onClick={edit.clear}>
                  Reset all textures
                </button>
              </div>
            )}
          </div>
        )}
      </details>
    </Group>
  );
}
