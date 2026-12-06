import { useStore } from '@/features/plans/application/plans.store';
import { modesOf } from '@/features/tools/application/tool-select.utils';
import type { ToolDef, ToolHow, ToolShell } from '@/features/tools/application/tool.model';

/**
 * Opens a tool: the shell opens its panel, or its own `run` does. A tool that lives in other modes switches to its first mode, and opens once the change has settled
 * (a mode change closes the panels of the mode it leaves, so opening at once would be undone).
 */
export function runTool(tool: ToolDef, shell: ToolShell, how: ToolHow): void {
  const go = () => {
    if (tool.panel) (how === 'open' ? shell.open : shell.toggle)(tool.panel);
    else tool.run?.(how);
  };
  const s = useStore.getState();
  const modes = modesOf(tool);
  if (modes.includes(s.view)) return go();
  s.setView(modes[0]);
  setTimeout(go, 0);
}
