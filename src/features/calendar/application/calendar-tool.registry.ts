// Registers the Calendar tool in the tool registry (Tools sheet, mode bar pins, command palette); imported once by src/app/_shell/tools.registry.ts.
import { CalendarBlankIcon } from '@phosphor-icons/react';
import { useCalendar } from '@/features/calendar/application/calendar.store';
import { registerTool } from '@/features/tools/application/tool-registry.store';

registerTool({
  id: 'calendar',
  label: 'Calendar',
  hint: 'What is coming up',
  keywords: 'events agenda',
  icon: CalendarBlankIcon,
  group: 'home',
  run: (how) =>
    how === 'open' ? useCalendar.getState().setOpen(true) : useCalendar.getState().toggle(),
  useActive: () => useCalendar((s) => s.open),
});
