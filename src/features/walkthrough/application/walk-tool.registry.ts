// Registers the Walk tool in the tool registry (Tools sheet, mode bar pins, command palette); imported once by src/app/_shell/tools.registry.ts.
import { PersonSimpleWalkIcon } from '@phosphor-icons/react';
import { registerTool } from '@/features/tools/application/tool-registry.store';
import { explodedNow } from '@/core/lib/exploded.store';
import { useToolMessage } from '@/features/tools/application/tool-message.store';
import { EXPLODED_WALK_HINT } from './walk-commands.utils';
import { walkHere } from './walk.store';

registerTool({
  id: 'walk',
  label: 'Walk',
  hint: 'Walk through the home in first person',
  keywords: 'walk through the home walkthrough first person tour inside',
  icon: PersonSimpleWalkIcon,
  group: 'explore',
  modes: ['live'],
  run: () => (explodedNow() ? useToolMessage.getState().say(EXPLODED_WALK_HINT) : walkHere()), // first person is not available while the house is apart
});
