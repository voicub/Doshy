'use client';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { withClothParam } from '@/features/appliances/domain/curtain-params.utils';
import {
  CLOTH_GATHERS,
  CLOTH_ROLES,
  MAX_HANG,
  clothOf,
  isClothGather,
  isClothRole,
} from '@/features/models/domain/cloth.model';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';
import MonoLabel from '@/core/components/ui/mono-label';
import NumField from '@/core/components/ui/num-field';
import { Group } from './inspector-shared';
import './curtain-options.css';

/**
 * What a real-model curtain adds to the curtain options: its role (which layer it follows), where the cloth gathers and the height it hangs from.
 * Each change is one `patch` (one undo step) and a value equal to the piece's own is not stored.
 */
export default function ClothOptions({ item }: { item: Item }) {
  const patch = useStore((s) => s.patch);
  const def = CATALOG[item.kind];
  const own = def?.cloth;
  const cloth = clothOf(own, item.params);
  if (!own || !cloth) return null;
  const top = def.h;
  const set = (
    key: 'curtainRole' | 'curtainGather' | 'clothHang',
    v?: number | string,
    o?: number | string,
  ) => patch('item', item.id, { params: withClothParam(item.params, key, v, o) });
  const help = CLOTH_ROLES.find((r) => r.id === cloth.role)?.help;
  return (
    <Group label="Curtain cloth">
      <label className="field cur-field">
        <MonoLabel>Curtain role</MonoLabel>
        <select
          value={cloth.role}
          onChange={(e) =>
            isClothRole(e.target.value) &&
            set('curtainRole', e.target.value, e.target.value === 'blackout' ? undefined : own.role)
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
      <label className="field cur-field">
        <MonoLabel>Gathers toward</MonoLabel>
        <select
          value={cloth.gather}
          onChange={(e) =>
            isClothGather(e.target.value) && set('curtainGather', e.target.value, own.gather)
          }
        >
          {CLOTH_GATHERS.map((g) => (
            <option key={g.id} value={g.id}>
              {g.label}
            </option>
          ))}
        </select>
      </label>
      <NumField
        label="Hangs from"
        unit="m"
        value={cloth.hang ?? top}
        step={0.05}
        min={0.05}
        max={Math.min(top, MAX_HANG)}
        live={false}
        onChange={(v) => set('clothHang', v >= top ? undefined : v)}
      />
      <small className="field-note">
        Metres above the bottom of the curtain. The top edge is the default; lower it when the rod
        sits below the top of the model.
      </small>
    </Group>
  );
}
