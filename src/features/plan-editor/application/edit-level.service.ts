import { useStore } from '@/features/plans/application/plans.store';
import { elevationOf, levelIdOf } from '@/features/plans/domain/levels.utils';

/** The level being edited and the height of its finished floor (world metres). */
export function activeLv(): { id: string; y: number } {
  const { plan, activeLevel } = useStore.getState();
  const id = levelIdOf(plan, { level: activeLevel });
  return { id, y: elevationOf(plan, id) };
}
