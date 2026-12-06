// Registers the History tool (command palette and the Y hotkey: the Layers sheet's Time tab is its door); imported once by src/app/_shell/tools.registry.ts.
import { ClockCounterClockwiseIcon } from '@phosphor-icons/react';
import { toggleReplay, useReplay } from '@/features/replay/application/replay.store';
import { registerTool } from '@/features/tools/application/tool-registry.store';

registerTool({
  id: 'history',
  label: 'History',
  hint: 'Scrub the last 24 hours, 7 or 30 days',
  keywords: 'replay time machine yesterday past layers',
  icon: ClockCounterClockwiseIcon,
  group: 'insight',
  modes: ['live'],
  tile: false,
  hotkey: 'Y',
  run: (how) => (how === 'open' ? useReplay.getState().show() : toggleReplay()),
  useActive: () => useReplay((s) => s.open),
});
