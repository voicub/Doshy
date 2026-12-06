// Registers the Mobile dashboards tool in the tool registry (Tools sheet, mode bar pins, command palette); imported once by src/app/_shell/tools.registry.ts.
import { DeviceMobileIcon } from '@phosphor-icons/react';
import { registerTool } from '@/features/tools/application/tool-registry.store';
import { useMobileConfigUi } from './mobile-config-ui.store';

// the palette already has the mobile rows (src/features/mobile/application/mobile-commands.utils.ts)
registerTool({
  id: 'mobile',
  label: 'Mobile dashboards',
  hint: 'Card dashboards for phones, with no 3D',
  keywords: 'phone cards dashboard configurator',
  icon: DeviceMobileIcon,
  group: 'manage',
  palette: false,
  run: () => useMobileConfigUi.getState().show(),
  useActive: () => useMobileConfigUi((s) => s.intent !== null),
});
