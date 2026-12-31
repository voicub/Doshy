// Registers the Exploded view tool in the tool registry (Tools sheet, mode bar pins, command palette); imported once by src/app/_shell/tools.registry.ts.
import { CubeTransparentIcon } from '@phosphor-icons/react';
import { useExploded } from '@/core/lib/exploded.store';
import { registerTool } from '@/features/tools/application/tool-registry.store';
import { useWalk, useWalkActive } from '@/features/walkthrough/application/walk.store';

registerTool({
  id: 'exploded',
  label: 'Exploded view',
  hint: 'Lift the storeys, or the floor, furniture, walls and roof, apart to see inside',
  keywords: 'exploded view explode layers levels storeys floors apart separate see inside on off',
  icon: CubeTransparentIcon,
  group: 'explore',
  modes: ['live', 'furniture', 'ha'],
  hotkey: 'O',
  run: () => {
    if (useWalk.getState().phase === 'off') useExploded.getState().toggle(); // not while somebody walks
  },
  useActive: () => useExploded((s) => s.amount > 0),
  useDisabled: useWalkActive, // first person is not available while the house is apart, and the reverse
});
