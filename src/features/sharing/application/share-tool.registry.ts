// Registers the Share tool in the tool registry (Tools sheet, mode bar pins, command palette); imported once by src/app/_shell/tools.registry.ts.
import { ShareNetworkIcon } from '@phosphor-icons/react';
import { registerTool } from '@/features/tools/application/tool-registry.store';
import { useShareUi } from './share-ui.store';

registerTool({
  id: 'share',
  label: 'Share',
  hint: 'A picture, a video or a read-only link',
  keywords: 'picture snapshot video link guest pieces pack',
  icon: ShareNetworkIcon,
  group: 'manage',
  run: () => useShareUi.getState().show('menu'),
});
