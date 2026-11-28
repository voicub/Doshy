import { useEffect } from 'react';
import { useMdiIcons } from '@/features/mdi-icons/application/mdi.store';
import type { MdiIcon } from '@/features/mdi-icons/domain/mdi.utils';
import { useStore } from '@/features/plans/application/plans.store';

/** The drawing of an icon: the one stored with the plan (a hand-picked icon), else the saved or downloaded one, else undefined (and it is asked for). */
export function useMdiIcon(name: string | undefined): MdiIcon | undefined {
  const inPlan = useStore((s) => (name ? s.plan.icons?.[name] : undefined));
  const known = useMdiIcons((s) => (name ? s.icons[name] : undefined));
  const want = useMdiIcons((s) => s.actions.want);
  useEffect(() => {
    if (name && !inPlan && !known) want(name);
  }, [name, inPlan, known, want]);
  return inPlan ?? known;
}
