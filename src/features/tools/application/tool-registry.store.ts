// The tool registry: the one place a feature says "this opens something the person can reach from the Tools sheet, a pin in the mode bar and the command palette".
// A feature registers in a `<name>-tool.registry.ts` file of its own and the shell imports that file once (src/app/_shell/tools.registry.ts); see docs/tools.md.
import { create } from 'zustand';
import { TOOL_GROUPS, type ToolDef } from '@/features/tools/application/tool.model';

type Registry = { tools: ToolDef[]; register: (def: ToolDef) => void };

/** Registered tools, by group then registration order. Registering the same id again replaces it (hot reload). */
export const useToolRegistry = create<Registry>()((set) => ({
  tools: [],
  register: (def) =>
    set((s) => {
      const at = s.tools.findIndex((t) => t.id === def.id);
      const tools = at >= 0 ? s.tools.map((t, i) => (i === at ? def : t)) : [...s.tools, def];
      return {
        tools: tools
          .map((t, i) => ({ t, i }))
          .sort(
            (a, b) => TOOL_GROUPS.indexOf(a.t.group) - TOOL_GROUPS.indexOf(b.t.group) || a.i - b.i,
          )
          .map((x) => x.t),
      };
    }),
}));

/** Call at module scope in the feature's own file. */
export const registerTool = (def: ToolDef): void => useToolRegistry.getState().register(def);

/** The registered tool with this id, if any. */
export const toolById = (id: string): ToolDef | undefined =>
  useToolRegistry.getState().tools.find((t) => t.id === id);
