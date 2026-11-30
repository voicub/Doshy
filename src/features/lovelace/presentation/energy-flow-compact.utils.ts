import type { FlowConfig } from '@/features/lovelace/domain/lovelace-energy-flow-config.utils';
import { flowLevel } from '@/features/lovelace/domain/lovelace-energy-flow-motion.utils';
import type { Scene, SceneNode } from '@/features/lovelace/domain/lovelace-energy-flow-scene.utils';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import { styleToCss, animationOf } from '@/features/lovelace/domain/lovelace-style.utils';
import {
  kindElement,
  nodeColor,
  nodeIcon,
  nodeName,
  nodeTip,
  valueHtml,
} from '@/features/lovelace/presentation/energy-flow-parts.utils';

// The compact layout: a row of chips, sources then the home then the consumers, with a small arrow between each chip and the home whose direction follows the flow. Presentation.

const FASTEST_S = 0.9;
const SLOWEST_S = 2.6;

function chip(
  ctx: CardContext,
  cfg: FlowConfig,
  scene: Scene,
  n: SceneNode,
  locale?: string,
  mark = '',
): string {
  const kind = kindElement(n);
  const entity = n.input?.entity;
  if (!ctx.visible(kind, entity)) return '';
  const color = nodeColor(ctx, n);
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
      animation: undefined,
    },
    null,
  );
  const anim = [animationOf(ctx.style('node', entity)).cls, animationOf(own).cls]
    .filter(Boolean)
    .join(' ');
  const name = nodeName(ctx, n);
  const act = entity ? ctx.act(kind, entity) : 'role="img"';
  const label = ctx.visible('node_label', entity)
    ? `<span class="ef-cname ef-name" style="${esc(ctx.css('node_label', entity))}">${name}</span>`
    : '';
  return `<span class="ef-cchip ${anim}${n.level === 0 ? ' idle' : ''}" data-key="c-${esc(n.key)}" style="--c:${color};${esc(box)}" ${act} data-tip="${esc(nodeTip(cfg, scene, n, name, locale))}">${nodeIcon(ctx, n, color)}<span style="min-width:0">${mark}${valueHtml(ctx, cfg, n, locale)}${label}</span></span>`;
}

function arrow(level: number, color: string, animated: boolean, id: string): string {
  const dur = SLOWEST_S - ((level - 1) / 7) * (SLOWEST_S - FASTEST_S);
  const dot = animated && level > 0 ? `<i style="--dur:${dur.toFixed(2)}s"></i>` : '';
  return `<span class="ef-carrow${level === 0 ? ' idle' : ''}" data-key="ar-${esc(id)}" style="--c:${color}" aria-hidden="true">${dot}</span>`;
}

const SOURCES = ['solar', 'grid', 'battery'];

/** A small triangle in a source chip: pointing at the home while the node gives power, away from it while it takes (export, charging). */
function marker(n: SceneNode): string {
  if (n.kind === 'solar' || n.level === 0) return '';
  return `<i class="ef-dir ${n.w < 0 ? 'out' : 'in'}"></i>`;
}

export function compactHtml(
  ctx: CardContext,
  cfg: FlowConfig,
  scene: Scene,
  animated: boolean,
  locale?: string,
): string {
  const moving = animated && cfg.particles;
  const home = scene.nodes.find((n) => n.key === 'home');
  const sources = scene.nodes
    .filter((n) => SOURCES.includes(n.kind))
    .map((n) => chip(ctx, cfg, scene, n, locale, marker(n)));
  const consumers = scene.nodes
    .filter((n) => !SOURCES.includes(n.kind) && n.kind !== 'home')
    .map((n) => chip(ctx, cfg, scene, n, locale));
  const parts: string[] = [];
  const level = (w: number) => flowLevel(w, scene.reference, cfg.idleW);
  if (sources.length) parts.push(`<span class="ef-cgroup wrap">${sources.join('')}</span>`);
  if (home && sources.length) {
    const inflow = scene.hub.filter((f) => f.to === 'home').reduce((a, f) => a + f.w, 0);
    parts.push(arrow(level(inflow), nodeColor(ctx, home), moving, 'in'));
  }
  if (home) parts.push(`<span class="ef-cgroup">${chip(ctx, cfg, scene, home, locale)}</span>`);
  if (consumers.length && home) {
    const outflow = scene.hub
      .filter((f) => f.from === 'home' && !['grid', 'battery'].includes(f.to))
      .reduce((a, f) => a + f.w, 0);
    parts.push(arrow(level(outflow), nodeColor(ctx, home), moving, 'out'));
    parts.push(`<span class="ef-cgroup wrap">${consumers.join('')}</span>`);
  }
  return `<div class="ef-compact">${parts.join('')}</div>`;
}
