// Registers the Plans tool and the plan file tools (templates, export, import, reset) in the tool registry (Tools sheet, mode bar pins, command palette); imported once by src/app/_shell/tools.registry.ts.
// The file tools show in Plan mode on the regular layout; the Plan menu of the tool rail (src/app/_shell/tool-rail.tsx) holds them on every layout.
import {
  ArrowCounterClockwiseIcon,
  DownloadSimpleIcon,
  FilePlusIcon,
  StackIcon,
  UploadSimpleIcon,
} from '@phosphor-icons/react';
import { exportPlan } from '@/features/plans/application/plan-file.service';
import { pickPlanFile } from '@/features/plans/application/plan-picker.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { starterPlan } from '@/features/plans/domain/starter-plan.utils';
import { useToolMessage } from '@/features/tools/application/tool-message.store';
import { registerTool } from '@/features/tools/application/tool-registry.store';

// the palette already has the plan rows (src/features/plans/application/plan-commands.utils.ts)
registerTool({
  id: 'plans',
  label: 'Plans',
  hint: 'Your plans: switch, rename, copy, delete',
  keywords: 'your plans homes switch',
  icon: StackIcon,
  group: 'manage',
  palette: false,
  panel: 'plans',
});

const planFile = { group: 'edit', modes: ['plan'], needs: 'regular', palette: false } as const;

registerTool({
  ...planFile,
  id: 'templates',
  label: 'Templates',
  hint: 'Start from a ready-made plan',
  icon: FilePlusIcon,
  panel: 'newplan',
});
registerTool({
  ...planFile,
  id: 'export-plan',
  label: 'Export plan',
  hint: 'Save this plan as a file',
  icon: DownloadSimpleIcon,
  run: () => void exportPlan(useStore.getState().plan),
});
registerTool({
  ...planFile,
  id: 'import-plan',
  label: 'Import plan',
  hint: 'Replace this plan with a plan file',
  icon: UploadSimpleIcon,
  run: () => pickPlanFile(useToolMessage.getState().say),
});
registerTool({
  ...planFile,
  id: 'reset-plan',
  label: 'Reset to starter',
  hint: 'Replace this plan with the starter house',
  icon: ArrowCounterClockwiseIcon,
  run: () => {
    if (confirm('Replace the plan with the starter house?'))
      useStore.getState().setPlan(starterPlan());
  },
});
