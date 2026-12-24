'use client';
import {
  CLOTH_GATHERS,
  CLOTH_ROLES,
  DEFAULT_CLOTH,
  isClothGather,
  isClothRole,
  type ClothSpec,
} from '@/features/models/domain/cloth.model';

/**
 * "This is a curtain" on the import form: ticked, the piece hangs on a wall and opens and closes like cloth (role and gathering side are chosen here and
 * can be changed per curtain later under Link). `value` null = not a curtain.
 */
export default function ModelImportCloth({
  value,
  onChange,
}: {
  value: ClothSpec | null;
  onChange: (v: ClothSpec | null) => void;
}) {
  const help = CLOTH_ROLES.find((r) => r.id === value?.role)?.help;
  return (
    <div className="field" role="group" aria-label="Curtain">
      <label className="pi-check">
        <input
          type="checkbox"
          checked={!!value}
          onChange={(e) => onChange(e.target.checked ? DEFAULT_CLOTH : null)}
        />{' '}
        This is a curtain
      </label>
      {value && (
        <>
          <label className="field">
            <span className="label">Curtain role</span>
            <select
              value={value.role}
              onChange={(e) =>
                isClothRole(e.target.value) && onChange({ ...value, role: e.target.value })
              }
            >
              {CLOTH_ROLES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
          {help && <small className="field-note">{help}</small>}
          <label className="field">
            <span className="label">Gathers toward</span>
            <select
              value={value.gather}
              onChange={(e) =>
                isClothGather(e.target.value) && onChange({ ...value, gather: e.target.value })
              }
            >
              {CLOTH_GATHERS.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              ))}
            </select>
          </label>
          <small className="field-note">
            It hangs on a wall like a window piece. Place it from My pieces.
          </small>
        </>
      )}
    </div>
  );
}
