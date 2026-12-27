// Registers the Optimise my home tool in the tool registry (Tools sheet, mode bar pins, command palette); imported once by src/app/_shell/tools.registry.ts.
import { GaugeIcon } from '@phosphor-icons/react';
import { registerTool } from '@/features/tools/application/tool-registry.store';
import { useModelFitUi } from './model-fit-ui.store';

registerTool({
  id: 'optimise-home',
  label: 'Optimise my home',
  hint: 'Make the heaviest 3D models lighter, and undo it any time',
  keywords:
    'fit to budget optimise models faster speed triangles textures lighter performance slow lag',
  icon: GaugeIcon,
  group: 'manage',
  run: () => useModelFitUi.getState().show(),
});
