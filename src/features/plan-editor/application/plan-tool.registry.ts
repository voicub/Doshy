// Registers the Plan mode tools (the drawing tools and the plan panels and file actions) in the tool registry; imported once by src/app/_shell/tools.registry.ts.
// They show in the Edit group of the Tools sheet on the regular layout; the tool rail (src/app/_shell/tool-rail.tsx, groups in rail-groups.utils.ts) starts the same tools on every layout.
import { BuildingsIcon, GlobeHemisphereEastIcon, ImageSquareIcon } from '@phosphor-icons/react';
import { PLAN_TOOLS } from '@/features/plan-editor/application/plan-tools.constants';
import { useStore } from '@/features/plans/application/plans.store';
import { registerTool } from '@/features/tools/application/tool-registry.store';

PLAN_TOOLS.forEach((t, i) =>
  registerTool({
    id: `draw-${t.tool}`,
    label: t.label,
    hint: t.hint,
    icon: t.icon,
    group: 'edit',
    modes: ['plan'],
    needs: 'regular',
    palette: false,
    hotkey: i < 9 ? String(i + 1) : undefined,
    run: () => useStore.getState().setTool(t.tool),
    useActive: () => useStore((s) => s.tool === t.tool),
  }),
);

const planAction = { group: 'edit', modes: ['plan'], needs: 'regular', palette: false } as const;

registerTool({
  ...planAction,
  id: 'building',
  label: 'Building and levels',
  hint: 'Floors, ceiling height and the roof',
  icon: BuildingsIcon,
  panel: 'building',
});
registerTool({
  ...planAction,
  id: 'site',
  label: 'Surroundings',
  hint: 'Neighbouring buildings, streets and the terrain',
  icon: GlobeHemisphereEastIcon,
  panel: 'site',
});
registerTool({
  ...planAction,
  id: 'trace',
  label: 'Trace image',
  hint: 'A floor plan picture to draw over',
  icon: ImageSquareIcon,
  panel: 'trace',
});
