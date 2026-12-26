import { HA_LOOK } from '@/features/lovelace/domain/lovelace-ha-look.utils';
import { planAction } from '@/features/lovelace/domain/lovelace-actions.utils';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import type { Hass } from '@/features/lovelace/domain/lovelace-hass.model';
import { cx, esc } from '@/features/lovelace/domain/lovelace-html.utils';
import {
  calmPalette,
  paletteColors,
  type PaletteMode,
} from '@/features/lovelace/domain/lovelace-shape-palette.utils';
import { rowTapAction } from '@/features/lovelace/domain/lovelace-shape-rows.utils';
import { styleToSvg } from '@/features/lovelace/domain/lovelace-style.utils';
import { runAction } from '@/features/lovelace/presentation/actions.runtime';
import type { CardConfig, View } from '@/features/lovelace/presentation/doshy-base.element';

// Pieces the four shape cards (pie, bar, radar, treemap) share: the heading, the empty state, the palette from the Look, the legend, the SVG style of an element and the
// tap action written on a row.

/** The colours of the Look's accents, as the palette functions want them. */
export const paletteOf = (view: View, n: number, mode: PaletteMode = 'look'): string[] => {
  const p = view.look.look.palette;
  const colors = paletteColors(p.accent, p.accent2, n, mode);
  return view.look.preset === HA_LOOK ? calmPalette(colors, p.bg1) : colors;
};

/** Text for a `data-tip` attribute: lines joined, escaped. */
export const tipOf = (...lines: (string | undefined)[]): string =>
  esc(lines.filter(Boolean).join('\n'));

/** The card heading: icon and title, when the config gives a name or an icon. */
export function titleHtml(ctx: CardContext): string {
  const name = ctx.cfg.name ? ctx.text('title', ctx.cfg.name) : '';
  const icon = ctx.cfg.icon && ctx.visible('title_icon') ? ctx.icon('title_icon') : '';
  if ((!name && !icon) || !ctx.visible('title')) return '';
  return `<div class="dc-head">${icon}${name ? `<div ${ctx.at('title', 'dc-title')}>${name}</div>` : ''}</div>`;
}

/** The empty, loading or unavailable state: one sentence in the middle of the card. */
export const emptyHtml = (message: string): string =>
  `<div class="dc-empty" role="status">${esc(message)}</div>`;

/** An SVG shape's style: the element's own style, `fallback` as its colour when it sets none. `fill: var(--dc-c)` in the CSS uses it. */
export const svgStyle = (
  ctx: CardContext,
  element: string,
  entity: string | undefined,
  fallback: string,
  extra = '',
): string =>
  [styleToSvg(ctx.style(element, entity), { stroke: fallback }), extra].filter(Boolean).join(';');

export type LegendItem = {
  key: string;
  name: string;
  color: string;
  detail?: string;
  off: boolean;
  entity?: string;
};

/** A legend of dots and names; with `toggle` each item is a button (`data-leg`) that hides or shows its series. */
export function legendHtml(
  ctx: CardContext,
  items: readonly LegendItem[],
  opts: { toggle: boolean; side: boolean },
): string {
  if (!items.length || !ctx.visible('legend')) return '';
  const rows = items
    .map((it) => {
      const att = opts.toggle
        ? `data-leg="${esc(it.key)}" role="button" tabindex="0" aria-pressed="${it.off ? 'false' : 'true'}" aria-label="${esc(`${it.name}: ${it.off ? 'show' : 'hide'}`)}"`
        : '';
      const dot = ctx.visible('legend_dot')
        ? `<span ${ctx.at('legend_dot', 'sh-dot', undefined, `background:${it.color}`)}></span>`
        : '';
      return `<div ${att} data-key="${esc(it.key)}" ${ctx.at('legend_item', cx('sh-leg-item', it.off && 'off'), it.entity)}>${dot}<span class="sh-leg-name dc-ellipsis">${esc(it.name)}</span>${it.detail ? `<span class="sh-leg-val dc-value">${esc(it.detail)}</span>` : ''}</div>`;
    })
    .join('');
  return `<div ${ctx.at('legend', cx('sh-legend', opts.side && 'side'))}>${rows}</div>`;
}

export const SHAPE_CSS = `
.dc-head .dc-title { white-space: normal; overflow-wrap: anywhere; }
.sh-legend { display: flex; flex-wrap: wrap; gap: 6px 14px; justify-content: center; min-width: 0; }
.sh-legend.side { flex-direction: column; flex-wrap: nowrap; justify-content: center; gap: 8px; min-width: 130px; max-width: 240px; flex: 1; }
.sh-leg-item { display: flex; align-items: center; gap: 7px; font-size: .85em; min-width: 0; padding: 3px 6px; border-radius: 8px; transition: opacity .25s, background .2s; }
.sh-leg-item[data-leg] { cursor: pointer; touch-action: manipulation; user-select: none; }
.sh-leg-item[data-leg]:hover { background: rgb(var(--ml-text-rgb) / .08); }
.sh-leg-item[data-leg]:focus-visible { outline: 2px solid var(--dc-accent); outline-offset: 1px; }
.sh-leg-item.off { opacity: .4; }
@media (pointer: coarse) {
  .sh-leg-item[data-leg] { position: relative; }
  .sh-leg-item[data-leg]::before { content: ''; position: absolute; inset: min(0px, calc((100% - 44px) / 2)); }
}
.sh-leg-item.off .sh-leg-name { text-decoration: line-through; }
.sh-dot { width: 10px; height: 10px; border-radius: 50%; flex: none; }
.sh-leg-name { flex: 1; min-width: 0; }
.sh-leg-val { opacity: .8; font-size: max(11px, .95em); }
.sh-svg text { fill: currentColor; }
`;

/** A tap on a row that has its own `tap_action` in `entities:` runs it. Returns whether it did (the base then must not run the card level action too). */
export function fireRowAction(
  host: HTMLElement,
  hass: Hass | undefined,
  cfg: CardConfig,
  entity: string | undefined,
): boolean {
  const own = rowTapAction(cfg, entity);
  if (!own || !entity) return false;
  void runAction(host, hass, planAction(own, undefined, entity, hass?.states[entity])).catch(
    (e: unknown) => console.error('doshy: action failed', e),
  );
  return true;
}
