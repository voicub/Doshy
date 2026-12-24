import { useMemo, useRef } from 'react';
import type { Fx, ItemMotion } from '@/features/devices/domain/item-frame.model';
import type { Def, Part } from '@/features/catalog/domain/catalog.utils';
import {
  curtainLayers,
  curtainOpenness,
  curtainRigOf,
  type CurtainLayer,
  type CurtainRig,
} from '@/features/appliances/domain/curtain.utils';
import { openingPoint } from '@/features/plans/domain/geometry.utils';
import { domainOf, isOpenState, type HAState } from '@/features/devices/domain/ha-state.model';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';
import { CURTAIN_EVENT } from '@/features/devices/domain/service-actions.utils';

const MAX_SPIN_RPM = 300; // faster than this aliases at 60 fps
const SWAY_RANGE = 1.0 + 0.25; // metres from an open window within which a curtain moves (plus a quarter of its width)

const swayable = (p: Part) => !p.r && !p.glow && p.s[2] <= 0.05 && p.s[1] >= 0.5;

/** What each part does when animated: spin (fans, drums) or, on curtains, sway from its top edge and, linked to a cover or sensor, draw open and closed (`drape`, moved by its own `layer`). */
function partEffects(def: Def, kind: string, rig: CurtainRig | null): Fx[] {
  const curtain = kind.includes('curtain') && !def.cloth; // a model curtain is one mesh: its stand-in box must not sway
  const drapes = new Map(
    [...(rig?.sheer?.drapes ?? []), ...(rig?.blackout?.drapes ?? [])].map((d) => [d.i, d]),
  );
  return def.parts.map((p, i) => {
    if (p.spin)
      return {
        kind: 'spin',
        axis: p.spin.axis,
        rad: (Math.min(p.spin.rpm, MAX_SPIN_RPM) * 2 * Math.PI) / 60,
        swing: p.spin.swing && (p.spin.swing * Math.PI) / 180,
        pivot: p.spin.pivot,
      };
    if (p.rise) return { kind: 'rise', k: p.rise, y0: p.p[1] };
    const drape = drapes.get(i);
    if (curtain && swayable(p)) return { kind: 'sway', phase: i * 0.83, drape, layer: p.layer };
    if (drape) return { kind: 'sway', phase: 0, still: true, drape, layer: p.layer }; // thick velvet: no sway, but it still moves
    return undefined;
  });
}

export function useItemMotion(item: Item, def: Def, st: HAState | undefined): ItemMotion {
  const curtain = item.kind.includes('curtain') || !!def.cloth;
  const nearOpen = useStore(
    (s) =>
      curtain &&
      s.plan.openings.some((o) => {
        const p = o.entity && isOpenState(s.states[o.entity]) ? openingPoint(s.plan, o) : undefined;
        return !!p && Math.hypot(p.x - item.x, p.y - item.y) <= SWAY_RANGE + item.w / 4;
      }),
  );
  const rig = useMemo(
    () => curtainRigOf(def, item.kind, item.params),
    [def, item.kind, item.params],
  );
  const fx = useMemo(() => partEffects(def, item.kind, rig), [def, item.kind, rig]);
  const layers = curtainLayers(item);
  const blackoutSt = useStore((s) =>
    layers.blackout.entity ? s.states[layers.blackout.entity] : undefined,
  );
  const goals: Record<CurtainLayer, number | undefined> = {
    sheer: curtainOpenness(st, layers.sheer),
    blackout: curtainOpenness(blackoutSt, layers.blackout),
  };
  const curtainCard =
    !!rig &&
    ((!!rig.sheer && domainOf(item.entity ?? '') === 'cover') ||
      (!!rig.blackout && domainOf(layers.blackout.entity ?? '') === 'cover'));
  const openCurtain = (x: number, y: number) =>
    window.dispatchEvent(new CustomEvent(CURTAIN_EVENT, { detail: { itemId: item.id, x, y } }));
  const drapeO = useRef<Record<number, number>>({});
  return { fx, goals, curtainCard, openCurtain, nearOpen, drapeO };
}
