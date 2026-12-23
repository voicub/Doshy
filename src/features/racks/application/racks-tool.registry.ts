// Registers the Racks tool in the tool registry (Tools sheet tile, mode bar pin, command palette); imported once by src/app/_shell/tools.registry.ts.
import { HardDrivesIcon } from '@phosphor-icons/react';
import { useStore } from '@/features/plans/application/plans.store';
import { racksOf } from '@/features/racks/domain/rack-ops.utils';
import { registerTool } from '@/features/tools/application/tool-registry.store';
import { useToolMessage } from '@/features/tools/application/tool-message.store';
import { openRackView } from './rack-commands.utils';
import { useRackUi } from './rack-ui.store';

// The rack opened last, so the tool comes back to it (the Rack panel's own switcher changes `open`).
let lastOpened: string | null = null;
useRackUi.subscribe((s) => {
  if (s.open) lastOpened = s.open;
});

/** The tile closes the open Rack panel; otherwise it opens the rack seen last, else the first rack of the plan, and says so calmly when there is none. */
function runRacks(how: 'toggle' | 'open'): void {
  const ui = useRackUi.getState();
  if (how === 'toggle' && ui.open) return ui.closeRack();
  const racks = racksOf(useStore.getState().plan);
  if (racks.length === 0)
    return useToolMessage
      .getState()
      .say('There is no rack in this plan yet. Add one from the catalog, under Rack.');
  openRackView(racks.find((r) => r.id === lastOpened)?.id ?? racks[0].id);
}

registerTool({
  id: 'racks',
  label: 'Racks',
  hint: 'Open a rack and see what is in it',
  keywords: 'rack server cabinet homelab network switch ups patch panel 19 inch',
  icon: HardDrivesIcon,
  group: 'home',
  modes: ['live'],
  // the palette already lists one `Open rack <name>` per rack (rack-command-provider.utils.ts); this tile is the way in for the Tools sheet and a pin
  run: runRacks,
});
