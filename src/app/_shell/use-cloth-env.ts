import { useMemo } from 'react';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { clothEnvOf, type ClothEnv } from '@/features/models/domain/cloth-env.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';

const shapeOf = (kind: string) => {
  const def = CATALOG[kind];
  return def ? { wall: !!def.wall } : undefined;
};

/**
 * What blows on a model curtain and what it hangs against (src/features/models/domain/cloth-env.utils.ts), or null for any other piece. The selector returns a string, so a
 * state poll that moves other entities renders nothing; the environment itself is rebuilt only when that string changes.
 */
export function useClothEnv(item: Item, active: boolean): ClothEnv | null {
  const key = useStore((s) => (active ? clothEnvOf(s.plan, s.states, item, shapeOf).key : ''));
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` already says everything the environment depends on
  return useMemo(() => {
    if (!active) return null;
    const s = useStore.getState();
    return clothEnvOf(s.plan, s.states, item, shapeOf);
  }, [key, active]);
}
