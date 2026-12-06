// Registers the History tool in the tool registry (Tools sheet, mode bar pins, command palette); imported once by src/app/_shell/tools.registry.ts.
import { ClockCounterClockwiseIcon } from '@phosphor-icons/react';
import { toggleReplay, useReplay } from '@/features/replay/application/replay.store';
import { registerTool } from '@/features/tools/application/tool-registry.store';

registerTool({
  id: 'history',
  label: 'History',
  hint: 'Scrub the last 24 hours, 7 or 30 days',
  keywords: 'replay time machine yesterday past',
  icon: ClockCounterClockwiseIcon,
  group: 'insight',
  modes: ['live'],
  hotkey: 'Y',
  run: (how) => (how === 'open' ? useReplay.getState().show() : toggleReplay()),
  useActive: () => useReplay((s) => s.open),
});
