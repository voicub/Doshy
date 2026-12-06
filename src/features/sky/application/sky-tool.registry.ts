// Registers the Night sky tool in the tool registry (Tools sheet, mode bar pins, command palette); imported once by src/app/_shell/tools.registry.ts.
import { MoonStarsIcon } from '@phosphor-icons/react';
import { useSkyChartUi } from '@/features/sky/application/sky-chart-ui.store';
import { registerTool } from '@/features/tools/application/tool-registry.store';

registerTool({
  id: 'night-sky',
  label: 'Night sky',
  hint: 'Stars, planets, the moon and the space station above your home',
  keywords: 'stars planets moon chart iss astronomy',
  icon: MoonStarsIcon,
  group: 'explore',
  modes: ['live'],
  run: () => useSkyChartUi.getState().show(),
  useActive: () => useSkyChartUi((s) => s.open),
});
