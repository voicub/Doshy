'use client';
import NumField from '@/core/components/ui/num-field';
import type { Def } from '@/features/catalog/domain/catalog.utils';
import { canTilt, hasTilt, normDeg } from '@/features/plans/domain/item-tilt.utils';
import type { Item } from '@/features/plans/domain/plan.model';
import { Group } from './inspector-shared';

const SNAP = 15;
const QUARTER = 90;

type Props = {
  item: Item;
  def: Def;
  /** Typed yaw: stopped by walls and solid pieces exactly like a drag (the inspector's `typed`). */
  typed: (p: Partial<Item>) => void;
  /** Pitch and roll: patched as they come, with no wall check (a tilt never changes the footprint). */
  set: (p: Partial<Item>) => void;
};

const LYING = 45; // from this much pitch or roll a piece counts as lying down

/**
 * Rotate on three axes: Yaw (about the vertical axis, as always), Pitch (X: the top tips forward) and Roll (Z: the top tips to the right), in degrees, 15 degree steps on the
 * steppers (type any number for a finer one), Lay flat (pitch 90: onto its back) and Stand up (brings a piece lying on its back or side upright; a slight lean stays) and Reset tilt. A piece that cannot tilt (wall, ceiling, stairs, pillar, rack, desk with
 * legs that move, vacuum, animal: `canTilt`) shows Yaw only. Every change is one undo step (NumField groups a held step).
 */
export default function RotateGroup({ item: it, def, typed, set }: Props) {
  const tilt = canTilt(def, it);
  const put = (key: 'rx' | 'rz', v: number) => set({ [key]: normDeg(v) || undefined });
  const pitch = it.rx ?? 0;
  const lying = Math.abs(pitch) >= LYING || Math.abs(it.rz ?? 0) >= LYING; // on its back or its side
  return (
    <Group label="Rotate" className="ins-rotate">
      <div className="grid3">
        <NumField
          label="Yaw"
          unit="deg"
          value={it.rot}
          step={SNAP}
          live={false}
          onChange={(rot) => typed({ rot: ((rot % 360) + 360) % 360 })}
        />
        {tilt && (
          <>
            <NumField
              label="Pitch (X)"
              unit="deg"
              value={pitch}
              step={SNAP}
              min={-180}
              max={180}
              live={false}
              onChange={(v) => put('rx', v)}
            />
            <NumField
              label="Roll (Z)"
              unit="deg"
              value={it.rz ?? 0}
              step={SNAP}
              min={-180}
              max={180}
              live={false}
              onChange={(v) => put('rz', v)}
            />
          </>
        )}
      </div>
      <div className="presets" role="group" aria-label="Turn">
        <button
          type="button"
          className="preset compact-only"
          onClick={() => typed({ rot: (it.rot + QUARTER) % 360 })}
        >
          Turn 90 deg
        </button>
        {tilt && (
          <>
            <button type="button" className="preset" onClick={() => put('rx', QUARTER)}>
              Lay flat
            </button>
            <button
              type="button"
              className="preset"
              disabled={!lying}
              onClick={() =>
                set({
                  ...(Math.abs(pitch) >= LYING ? { rx: undefined } : {}),
                  ...(Math.abs(it.rz ?? 0) >= LYING ? { rz: undefined } : {}),
                })
              }
            >
              Stand up
            </button>
            <button
              type="button"
              className="preset"
              disabled={!hasTilt(it)}
              onClick={() => set({ rx: undefined, rz: undefined })}
            >
              Reset tilt
            </button>
          </>
        )}
      </div>
      {!tilt && (
        <small className="field-note">
          This piece turns about the vertical axis only (it is fixed to a wall, ceiling, rack or its
          own mechanism).
        </small>
      )}
    </Group>
  );
}
