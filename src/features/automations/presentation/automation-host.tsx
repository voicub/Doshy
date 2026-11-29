'use client';
import dynamic from 'next/dynamic';
import { useAutomationUi } from '@/features/automations/application/automation-ui.store';

const AutomationSheet = dynamic(() =>
  import('@/features/automations/presentation/automation-sheet.sheet').then(
    (m) => m.AutomationSheet,
  ),
);

/** Shows the automation sheet when something asked for it ("Make it do something..." on a device, the palette, the Scenes panel); it loads the first time. */
export function AutomationHost() {
  const open = useAutomationUi((s) => s.open);
  return open ? <AutomationSheet /> : null;
}
