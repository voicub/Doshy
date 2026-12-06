// Registers the Notifications tool in the tool registry (Tools sheet, mode bar pins, command palette); imported once by src/app/_shell/tools.registry.ts.
import { BellIcon } from '@phosphor-icons/react';
import { useInbox } from '@/features/alerts/application/inbox.store';
import { registerTool } from '@/features/tools/application/tool-registry.store';

registerTool({
  id: 'notifications',
  label: 'Notifications',
  hint: 'Messages and updates',
  keywords: 'inbox alerts messages updates',
  icon: BellIcon,
  group: 'home',
  run: (how) => (how === 'open' ? useInbox.getState().setOpen(true) : useInbox.getState().toggle()),
  useActive: () => useInbox((s) => s.open),
  useBadge: () => useInbox((s) => s.notifications.length),
});
