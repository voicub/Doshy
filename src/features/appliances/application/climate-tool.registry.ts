// Registers the Climate tool in the tool registry (Tools sheet, mode bar pins, command palette); imported once by src/app/_shell/tools.registry.ts.
import { ThermometerIcon } from '@phosphor-icons/react';
import { registerTool } from '@/features/tools/application/tool-registry.store';

registerTool({
  id: 'climate',
  label: 'Climate',
  hint: 'Thermostats, heating and cooling',
  keywords: 'thermostat heating cooling air conditioning temperature',
  icon: ThermometerIcon,
  group: 'home',
  modes: ['live'],
  hotkey: 'H',
  panel: 'climate',
});
