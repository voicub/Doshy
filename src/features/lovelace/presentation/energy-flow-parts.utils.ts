import type { FlowConfig } from '@/features/lovelace/domain/lovelace-energy-flow-config.utils';
import {
  batteryEta,
  percentText,
  powerParts,
} from '@/features/lovelace/domain/lovelace-energy-flow-format.utils';
import type { Scene, SceneNode } from '@/features/lovelace/domain/lovelace-energy-flow-scene.utils';
import type { FlowNodeKind } from '@/features/lovelace/domain/lovelace-energy-flow-sources.utils';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import {
  colorValue,
  cssValue,
  styleToCss,
  styleToSvg,
  animationOf,
} from '@/features/lovelace/domain/lovelace-style.utils';

// Shared pieces of the energy flow layouts: node colours, names and icons, the node disc (icon, value, ring), the figure chips and the legend. Presentation: it builds HTML text.

/** discs smaller than this show only the icon (the tooltip has the rest) */
const TINY_R = 24;
export const GRID_IMPORT = '#4f9dff';
export const GRID_EXPORT = '#a78bfa';
const FALLBACK_NAME: Record<FlowNodeKind, string> = {
  solar: 'Solar',
  grid: 'Grid',
  battery: 'Battery',
  home: 'Home',
  ev: 'EV',
  heat_pump: 'Heat pump',
  water_heater: 'Water heater',
  device: 'Device',
};
const DEFAULT_ICON: Record<FlowNodeKind, string> = {
  solar: 'mdi:solar-power-variant',
  grid: 'mdi:transmission-tower',
  battery: 'mdi:battery-high',
  home: 'mdi:home-lightning-bolt',
  ev: 'mdi:car-electric',
  heat_pump: 'mdi:heat-pump',
  water_heater: 'mdi:water-boiler',
  device: 'mdi:power-plug',
};

/** The element id whose style a node uses (devices share one). */
export const kindElement = (n: SceneNode): string => n.kind;

/** The CSS colour of a node: the device row's colour, the node's element colour, the grid's import or export colour. */
export function nodeColor(ctx: CardContext, n: SceneNode): string {
  const entity = n.input?.entity;
  const own = n.input?.color ? colorValue(n.input.color) : '';
  if (own) return own;
  const s = ctx.style(kindElement(n), entity).color;
  if (s) return colorValue(s) || 'var(--ml-accent)';
  if (n.kind === 'grid') return n.state === 'export' ? GRID_EXPORT : GRID_IMPORT;
  return 'var(--ml-accent)';
}

export function nodeName(ctx: CardContext, n: SceneNode): string {
  const entity = n.input?.entity;
  const fallback =
    n.input?.name ?? (n.kind === 'device' && entity ? ctx.name(entity) : FALLBACK_NAME[n.kind]);
  return ctx.text(kindElement(n), fallback, entity);
}

/** A name as plain text (tooltips, aria labels): the HTML escaping is undone for the attribute escaper to redo. */
export const plainName = (html: string): string =>
  html
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

function batteryIcon(n: SceneNode): string {
  const pct = n.soc ?? 100;
  const step = Math.min(100, Math.max(0, Math.round(pct / 10) * 10));
  const base =
    step >= 100 ? 'mdi:battery' : step <= 0 ? 'mdi:battery-outline' : `mdi:battery-${step}`;
  return n.state === 'charging'
    ? step >= 100 || step <= 0
      ? 'mdi:battery-charging'
      : `mdi:battery-charging-${step}`
    : base;
}

/** The icon markup of a node. Precedence for the glyph: the node's element, the device row, a battery that follows its level, the default. */
export function nodeIcon(ctx: CardContext, n: SceneNode, nodeCol: string): string {
  const kind = kindElement(n);
  const entity = n.input?.entity;
  const own = ctx.style(kind, entity);
  const generic = ctx.style('node_icon', entity);
  if (own.visible === false || generic.visible === false) return '';
  const glyph =
    own.icon || n.input?.icon || (n.kind === 'battery' ? batteryIcon(n) : DEFAULT_ICON[n.kind]);
  const picture =
    own.picture && /^(https?:)?\/\/|^\/|^data:image\//i.test(own.picture) && cssValue(own.picture)
      ? own.picture
      : '';
  const css = styleToCss({ ...generic, color: undefined, icon: undefined }, null);
  const anim = [animationOf(generic).cls, animationOf(own).cls].filter(Boolean).join(' ');
  const iconColor = generic.color ? colorValue(generic.color) : nodeCol;
  const inner = picture
    ? `<img alt="" src="${esc(picture)}">`
    : `<ha-icon icon="${esc(glyph)}"></ha-icon>`;
  return `<span class="dc-icon ${anim}" part="icon" style="${esc(`color:${iconColor};${css};${animationOf(generic).style}`)}">${inner}</span>`;
}

/** `2.65` and `kW` as the value markup, or the text a template made. */
export function valueHtml(
  ctx: CardContext,
  cfg: FlowConfig,
  n: SceneNode,
  locale?: string,
): string {
  const p = powerParts(n.absW, cfg.unit, cfg.decimals, locale);
  const custom = ctx.style('node_value', n.input?.entity).text;
  const body = custom
    ? ctx.text('node_value', p.text, n.input?.entity)
    : n.guessed
      ? 'n/a'
      : `${esc(p.num)}<small>${p.unit}</small>`;
  return `<span class="ef-val" style="${esc(ctx.css('node_value', n.input?.entity))}">${body}</span>`;
}

function ringHtml(
  ctx: CardContext,
  pct: number,
  color: string,
  entity: string | undefined,
  tip?: string,
): string {
  const style = ctx.style('soc_ring', entity);
  if (style.visible === false) return '';
  const p = Math.max(0, Math.min(100, pct));
  const css = styleToSvg(style, { stroke: color });
  return `<svg class="ef-ring" viewBox="0 0 100 100" aria-hidden="true"${tip ? ` data-tip="${esc(tip)}"` : ''}><circle class="ef-ring-bg" cx="50" cy="50" r="46" pathLength="100"/>${p >= 0.5 ? `<circle class="ef-ring-fg" cx="50" cy="50" r="46" pathLength="100" stroke-dasharray="${p.toFixed(1)} 100" style="${esc(css)}"/>` : ''}</svg>`;
}

const STATE_WORD: Record<string, string> = {
  import: 'Importing',
  export: 'Exporting',
  charging: 'Charging',
  discharging: 'Discharging',
  idle: 'Idle',
  active: '',
};

/** The tooltip text of a node. */
export function nodeTip(
  cfg: FlowConfig,
  scene: Scene,
  n: SceneNode,
  name: string,
  locale?: string,
): string {
  const lines = [
    plainName(name),
    `${powerParts(n.absW, cfg.unit, cfg.decimals, locale).text}${STATE_WORD[n.state] ? `, ${STATE_WORD[n.state].toLowerCase()}` : ''}`,
  ];
  if (n.soc !== null) lines.push(`Level ${percentText(n.soc / 100, locale)}`);
  if (n.kind === 'battery') {
    const eta = batteryEta(n.soc, n.input?.capacityKwh, -n.w, cfg.idleW);
    if (eta) lines.push(`Until ${eta.to}: ${eta.text}`);
  }
  if (n.kind === 'home' && scene.balance.selfSufficiency !== null)
    lines.push(`Self-sufficient ${percentText(scene.balance.selfSufficiency, locale)}`);
  if (n.derived) lines.push('Worked out from the other readings');
  if (n.guessed) lines.push('No reading: the sensor is missing or unavailable');
  return lines.join('\n');
}

export type DiscOptions = { x: number; y: number; r: number };

/** One node of the diagram and orbit layouts: the disc with icon, value and ring, and the name below. */
export function nodeHtml(
  ctx: CardContext,
  cfg: FlowConfig,
  scene: Scene,
  n: SceneNode,
  o: DiscOptions,
  locale?: string,
): string {
  const kind = kindElement(n);
  const entity = n.input?.entity;
  if (!ctx.visible(kind, entity)) return '';
  const color = nodeColor(ctx, n);
  const name = nodeName(ctx, n);
  const own = ctx.style(kind, entity);
  const box = styleToCss(
    {
      ...ctx.style('node', entity),
      ...own,
      color: undefined,
      icon: undefined,
      picture: undefined,
      size: undefined,
      text: undefined,
      opacity: undefined,
      animation: undefined,
    },
    null,
  );
  const anim = [animationOf(ctx.style('node', entity)).cls, animationOf(own).cls]
    .filter(Boolean)
    .join(' ');
  const showName = ctx.visible('node_label', entity) && own.text !== '';
  const label = showName
    ? `<div class="ef-name" style="${esc(ctx.css('node_label', entity))}">${name}</div>`
    : '';
  const selfPct =
    n.kind === 'home' && cfg.showStats && cfg.stats.includes('self_sufficiency')
      ? scene.balance.selfSufficiency
      : null;
  const ring =
    n.soc !== null && (n.kind === 'battery' || n.kind === 'ev')
      ? ringHtml(ctx, n.soc, color, entity, `${plainName(name)} ${percentText(n.soc / 100)}`)
      : selfPct !== null
        ? ringHtml(ctx, selfPct * 100, color, entity)
        : '';
  const act = entity ? ctx.act(kind, entity) : 'role="img"';
  const idle = `${n.level === 0 ? ' idle' : ''}${o.r < TINY_R ? ' tiny' : ''}`;
  const opacity = typeof own.opacity === 'number' ? `opacity:${own.opacity};` : '';
  const aria = `${plainName(name)} ${powerParts(n.absW, cfg.unit, cfg.decimals, locale).text}`;
  return `<div class="ef-node ef-k-${n.kind}${idle}" data-key="node-${esc(n.key)}" style="left:${o.x.toFixed(1)}px;top:${o.y.toFixed(1)}px;--r:${o.r.toFixed(1)}px;--c:${color};${esc(opacity)}" ${act} aria-label="${esc(aria)}" data-tip="${esc(nodeTip(cfg, scene, n, name, locale))}" data-tip-color="${esc(color.startsWith('var(') ? '' : color)}">
<div class="ef-disc ${anim}" style="${esc(box)}">${ring}<span class="ef-ic">${nodeIcon(ctx, n, color)}</span>${valueHtml(ctx, cfg, n, locale)}</div>${label}</div>`;
}

/** Figure chips: self-sufficiency, self-consumption, the balance of the moment. */
export function statsHtml(
  ctx: CardContext,
  cfg: FlowConfig,
  scene: Scene,
  locale?: string,
): string {
  if (!cfg.showStats || !ctx.visible('chip')) return '';
  const b = scene.balance;
  const chips: string[] = [];
  const chip = (text: string, color: string, tip: string) =>
    `<span class="ef-chip ${ctx.anim('chip')}" style="${esc(`--c:${color};${ctx.css('chip')}`)}" data-tip="${esc(tip)}"><i class="ef-dot"></i>${text}</span>`;
  const solar = colorValue(ctx.style('solar').color) || '#ffb020';
  const home = colorValue(ctx.style('home').color) || 'var(--ml-accent)';
  const pct = (v: number | null) => (v === null ? '' : percentText(v, locale));
  for (const s of cfg.stats) {
    if (s === 'self_sufficiency' && b.selfSufficiency !== null)
      chips.push(
        chip(
          `${ctx.text('chip', 'Self-sufficient')} <b>${pct(b.selfSufficiency)}</b>`,
          home,
          'Share of the home use that comes from solar and battery',
        ),
      );
    if (s === 'self_consumption' && b.selfConsumption !== null)
      chips.push(
        chip(
          `${ctx.text('chip', 'Self-consumption')} <b>${pct(b.selfConsumption)}</b>`,
          solar,
          'Share of the solar energy used at home or stored',
        ),
      );
    if (s === 'balance' && scene.nodes.some((n) => n.kind === 'grid')) {
      const w = Math.abs(b.gridNet);
      const word = b.gridNet > 0 ? 'Importing' : b.gridNet < 0 ? 'Exporting' : 'Balanced';
      const color = b.gridNet < 0 ? GRID_EXPORT : GRID_IMPORT;
      chips.push(
        chip(
          `${ctx.text('chip', word)}${w > 0 ? ` <b>${esc(powerParts(w, cfg.unit, cfg.decimals, locale).text)}</b>` : ''}`,
          color,
          'Power at the grid connection right now',
        ),
      );
    }
  }
  return chips.length ? `<div class="ef-stats">${chips.join('')}</div>` : '';
}

export function legendHtml(ctx: CardContext, cfg: FlowConfig, scene: Scene): string {
  if (!cfg.showLegend || !ctx.visible('legend')) return '';
  const seen = scene.nodes.filter((n) => ['solar', 'grid', 'battery', 'home'].includes(n.kind));
  const items = seen
    .map((n) => `<span><i style="--c:${nodeColor(ctx, n)}"></i>${nodeName(ctx, n)}</span>`)
    .join('');
  return items ? `<div class="ef-legend" style="${esc(ctx.css('legend'))}">${items}</div>` : '';
}
