// Registers the Backup tool in the tool registry (Tools sheet, mode bar pins, command palette); imported once by src/app/_shell/tools.registry.ts.
import { ArchiveIcon } from '@phosphor-icons/react';
import { registerTool } from '@/features/tools/application/tool-registry.store';
import { useBackupUi } from './backup-ui.store';

registerTool({
  id: 'backup',
  label: 'Backup and move',
  hint: 'Export or import your plans, pieces and 3D models',
  keywords: 'export import backup move zip restore library add-on home assistant',
  icon: ArchiveIcon,
  group: 'manage',
  run: () => useBackupUi.getState().show(),
});
