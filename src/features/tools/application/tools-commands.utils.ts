import type { Cmd } from '@/features/commands/domain/command.model';
import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { useToolRegistry } from '@/features/tools/application/tool-registry.store';

/**
 * The palette's rows for every registered tool: the same list the Tools sheet and the bar's pins read, so a tool is added in one place.
 * A row is `act:<id>`, searched by the tool's label, hint, keywords and hotkey; running it opens the tool (the shell decides how: `onTool`).
 */
export const toolsCommandProvider: ICommandProvider = {
  blocks: ({ handlers: h }) => [
    {
      slot: COMMAND_SLOT.tools,
      rows: useToolRegistry
        .getState()
        .tools.filter((t) => t.palette !== false)
        .map((t): Cmd => ({
          id: `act:${t.id}`,
          group: 'Actions',
          label: t.label,
          hay: `${t.label} ${t.hint} ${t.keywords ?? ''}`,
          meta: t.hotkey ?? t.hint,
          run: () => h.onTool(t.id),
        })),
    },
  ],
};
