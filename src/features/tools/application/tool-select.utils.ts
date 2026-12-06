import { VIEWS } from '@/features/plans/domain/plan-view-state.model';
import { GROUP_LABEL, TOOL_GROUPS, type ToolDef, type ToolEnv, type ToolGroup } from './tool.model';

/** Everything but the mode: the kiosk hides the developer rows, a palette-only tool is no tile, a TV tool needs a TV, a layout tool needs its layout. */
export function usable(tool: ToolDef, env: ToolEnv): boolean {
  if (tool.tile === false) return false;
  if (env.kiosk && tool.kiosk === false) return false;
  if (tool.needs === 'tv') return env.hasTv;
  if (tool.needs === 'compact') return env.compact;
  if (tool.needs === 'regular') return !env.compact;
  return true;
}

/** The modes a tool shows in. */
export const modesOf = (tool: ToolDef) => tool.modes ?? VIEWS;

/** Whether the tool shows in the current mode (the bar's pins, the sheet's groups). */
export const visible = (tool: ToolDef, env: ToolEnv): boolean =>
  usable(tool, env) && modesOf(tool).includes(env.view);

/** The visible tools of each group, in registry order, empty groups left out. */
export function groupTools(
  tools: readonly ToolDef[],
  env: ToolEnv,
): { group: ToolGroup; tools: ToolDef[] }[] {
  const shown = tools.filter((t) => visible(t, env));
  return TOOL_GROUPS.map((group) => ({
    group,
    tools: shown.filter((t) => t.group === group),
  })).filter((g) => g.tools.length > 0);
}

const words = (q: string) => q.toLowerCase().split(/\s+/).filter(Boolean);

/** The text the search reads for a tool. */
const haystack = (t: ToolDef) =>
  `${t.label} ${t.hint} ${t.keywords ?? ''} ${GROUP_LABEL[t.group]}`.toLowerCase();

/**
 * The tools a search finds, best first: every word must appear; a label that starts with the query ranks above one that contains it, above a match in the hint or keywords.
 * Searches every mode (running a tool from another mode switches to it, as the palette does); the kiosk and layout rules still apply.
 */
export function searchTools(tools: readonly ToolDef[], q: string, env: ToolEnv): ToolDef[] {
  const ws = words(q);
  if (ws.length === 0) return [];
  const rank = (t: ToolDef) => {
    const label = t.label.toLowerCase();
    if (label.startsWith(ws[0])) return 0;
    return ws.every((w) => label.includes(w)) ? 1 : 2;
  };
  return tools
    .filter((t) => usable(t, env) && ws.every((w) => haystack(t).includes(w)))
    .map((t, i) => ({ t, i, r: rank(t) }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((x) => x.t);
}

export type Box = { left: number; top: number; right: number; bottom: number };
export type NavKey = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown' | 'Home' | 'End';

/** Where an arrow key moves focus in a grid of tiles: sideways along the reading order, up and down to the nearest tile of the next row. Returns `from` when there is nowhere to go. */
export function nextFocus(boxes: readonly Box[], from: number, key: NavKey): number {
  const last = boxes.length - 1;
  if (last < 0) return -1;
  if (key === 'Home') return 0;
  if (key === 'End') return last;
  if (key === 'ArrowLeft') return Math.max(0, from - 1);
  if (key === 'ArrowRight') return Math.min(last, from + 1);
  const cur = boxes[from];
  if (!cur) return 0;
  const cx = (cur.left + cur.right) / 2;
  const cy = (cur.top + cur.bottom) / 2;
  const sign = key === 'ArrowDown' ? 1 : -1;
  const row = boxes
    .map((b, i) => ({
      i,
      dy: ((b.top + b.bottom) / 2 - cy) * sign,
      dx: Math.abs((b.left + b.right) / 2 - cx),
    }))
    .filter((c) => c.dy > 2);
  if (row.length === 0) return from;
  const near = Math.min(...row.map((c) => c.dy));
  return row.filter((c) => c.dy <= near + 4).sort((a, b) => a.dx - b.dx)[0].i;
}
