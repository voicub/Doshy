// Registers the Scenes tool in the tool registry (Tools sheet, mode bar pins, command palette); imported once by src/app/_shell/tools.registry.ts.
import { SparkleIcon } from '@phosphor-icons/react';
import { registerTool } from '@/features/tools/application/tool-registry.store';

registerTool({
  id: 'scenes',
  label: 'Scenes',
  hint: 'Movie night, good morning, away: many devices at once',
  keywords: 'movie night good morning away bedtime edit make new scene',
  icon: SparkleIcon,
  group: 'control',
  modes: ['live'],
  panel: 'scenes',
});
