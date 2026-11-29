import type { Cmd, PaletteContext } from './command.model';
import type { ICommandProvider } from './command-provider.service.interface';

/** Every query word must appear as a substring; otherwise fall back to an in-order character match (weaker). */
export function score(query: string, hay: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 1;
  const h = hay.toLowerCase();
  if (q.split(/\s+/).every((w) => h.includes(w))) return 2 + (h.startsWith(q) ? 1 : 0);
  let k = 0;
  const flat = q.replace(/\s+/g, '');
  for (const ch of h) if (ch === flat[k] && ++k === flat.length) return 1;
  return 0;
}

/** The rows that match `q`, best first; equal scores keep the palette order. Loose in-order matches only show up when nothing matches as a substring. */
export function rankCommands(all: readonly Cmd[], q: string): Cmd[] {
  const scored = all.map((c, i) => ({ c, i, s: score(q, c.hay) }));
  const best = Math.max(...scored.map((x) => x.s), 0);
  return scored
    .filter((x) => x.s > 0 && (best < 2 || x.s >= 2))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.c);
}

/** The palette's list: the blocks of every provider that serves the mode, by slot. The command box (`ask`) takes the palette's body, so it lists nothing. */
export function buildCommandRows(
  providers: readonly ICommandProvider[],
  ctx: PaletteContext,
): Cmd[] {
  if (ctx.mode === 'ask') return [];
  return providers
    .filter((p) => (p.modes ?? ['all']).includes(ctx.mode))
    .flatMap((p) => p.blocks(ctx))
    .sort((a, b) => a.slot - b.slot)
    .flatMap((b) => b.rows);
}
