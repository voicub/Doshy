// Registers the Energy tool in the tool registry (Tools sheet, mode bar pins, command palette); imported once by src/app/_shell/tools.registry.ts.
import { LightningIcon } from '@phosphor-icons/react';
import { useEnergyUi } from '@/features/energy/application/energy-ui.store';
import { registerTool } from '@/features/tools/application/tool-registry.store';

registerTool({
  id: 'energy',
  label: 'Energy',
  hint: 'Solar, grid, battery and what the home uses',
  keywords: 'power solar grid battery electricity',
  icon: LightningIcon,
  group: 'home',
  modes: ['live'],
  hotkey: 'N',
  run: (how) =>
    how === 'open' ? useEnergyUi.getState().set(true) : useEnergyUi.getState().toggle(),
  useActive: () => useEnergyUi((s) => s.open),
});
