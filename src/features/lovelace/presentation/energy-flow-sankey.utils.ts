import type { FlowConfig } from '@/features/lovelace/domain/lovelace-energy-flow-config.utils';
import { powerParts } from '@/features/lovelace/domain/lovelace-energy-flow-format.utils';
import { flowLevel } from '@/features/lovelace/domain/lovelace-energy-flow-motion.utils';
import {
  sankeyLayout,
  type SankeyLinkIn,
  type SankeyNodeIn,
} from '@/features/lovelace/domain/lovelace-energy-flow-sankey.utils';
import type { Scene, SceneNode } from '@/features/lovelace/domain/lovelace-energy-flow-scene.utils';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { clamp } from '@/features/lovelace/domain/lovelace-format.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import { colorValue, styleToSvg } from '@/features/lovelace/domain/lovelace-style.utils';
import {
  GRID_EXPORT,
  GRID_IMPORT,
  nodeColor,
  nodeName,
  plainName,
} from '@/features/lovelace/presentation/energy-flow-parts.utils';
import type { StageInput } from '@/features/lovelace/presentation/energy-flow-diagram.utils';

// The live Sankey layout: sources on the left, where they go in the middle, what the home spends on the right. Bands are as thick as the power, a light texture runs along them
// at the full tier. Presentation.

type Col = { id: string; node: SceneNode | null; label: string; color: string; w: number };

const OTHER = 'other';
const MIN_H = 200;
const MAX_H = 380;
const ROW_H = 46;
const LABEL_SPACING = 30;

function columns(ctx: CardContext, scene: Scene): { cols: Col[][]; links: SankeyLinkIn[] } {
  const b = scene.balance;
  const node = (k: string) => scene.nodes.find((n) => n.key === k) ?? null;
  const col = (id: string, n: SceneNode | null, label: string, color: string, w: number): Col => ({
    id,
    node: n,
    label,
    color,
    w,
  });
  const solar = node('solar');
  const grid = node('grid');
  const battery = node('battery');
  const home = node('home')!;
  const homeColor = nodeColor(ctx, home);
  const left: Col[] = [];
  if (solar) left.push(col('solar', solar, nodeName(ctx, solar), nodeColor(ctx, solar), solar.w));
  if (grid) left.push(col('grid:in', grid, nodeName(ctx, grid), GRID_IMPORT, Math.max(0, grid.w)));
  if (battery)
    left.push(
      col(
        'battery:out',
        battery,
        nodeName(ctx, battery),
        nodeColor(ctx, battery),
        Math.max(0, battery.w),
      ),
    );
  const mid: Col[] = [col('home', home, nodeName(ctx, home), homeColor, home.w)];
  if (battery)
    mid.push(
      col(
        'battery:in',
        battery,
        nodeName(ctx, battery),
        nodeColor(ctx, battery),
        Math.max(0, -battery.w),
      ),
    );
  if (grid) mid.push(col('grid:out', grid, nodeName(ctx, grid), GRID_EXPORT, Math.max(0, -grid.w)));
  const consumers = scene.nodes.filter((n) =>
    ['ev', 'heat_pump', 'water_heater', 'device'].includes(n.kind),
  );
  const used = consumers.reduce((a, n) => a + n.w, 0);
  const right: Col[] = consumers.map((n) =>
    col(n.key, n, nodeName(ctx, n), nodeColor(ctx, n), n.w),
  );
  if (consumers.length)
    right.push(col(OTHER, null, 'Rest of home', homeColor, Math.max(0, home.w - used)));
  const map: Record<string, string> = {
    'solar>home': 'solar>home',
    'solar>battery': 'solar>battery:in',
    'solar>grid': 'solar>grid:out',
    'battery>home': 'battery:out>home',
    'battery>grid': 'battery:out>grid:out',
    'grid>home': 'grid:in>home',
    'grid>battery': 'grid:in>battery:in',
  };
  const links: SankeyLinkIn[] = b.flows.flatMap((f) => {
    const m = map[f.id];
    if (m) {
      const [from, to] = m.split('>');
      return [{ id: f.id, from, to, w: f.w }];
    }
    return consumers.some((n) => n.key === f.to)
      ? [{ id: f.id, from: 'home', to: f.to, w: f.w }]
      : [];
  });
  if (consumers.length)
    links.push({ id: 'home>other', from: 'home', to: OTHER, w: Math.max(0, home.w - used) });
  return { cols: [left, mid, ...(right.length ? [right] : [])], links };
}

export function sankeyHtml(
  ctx: CardContext,
  cfg: FlowConfig,
  scene: Scene,
  s: StageInput,
  locale?: string,
): string {
  const { cols, links } = columns(ctx, scene);
  const width = Math.max(240, s.width);
  const rows = Math.max(...cols.map((c) => c.filter((x) => x.w > 0).length), 1);
  const height = clamp(Math.max(s.minHeight, rows * ROW_H + 20, width * 0.55), MIN_H, MAX_H);
  const gutter = clamp(width * 0.21, 62, 120);
  const lay = sankeyLayout({
    width,
    height,
    columns: cols.map((c) => c.map((x) => ({ id: x.id, w: x.w }) as SankeyNodeIn)),
    links,
    gutter,
    barWidth: 12,
  });
  const byId = new Map(cols.flat().map((c) => [c.id, c]));
  const bands = lay.bands.map((band) => {
    const from = byId.get(band.from)!;
    const to = byId.get(band.to);
    const entity = from.node?.input?.entity ?? to?.node?.input?.entity;
    const style = ctx.style('edge', entity);
    if (style.visible === false) return '';
    const color = style.color ? colorValue(style.color) : from.color;
    const css = styleToSvg({ ...style, width: undefined }, { stroke: color });
    const level = flowLevel(band.value, scene.reference, cfg.idleW);
    const tex =
      s.animated && cfg.particles && level > 0
        ? `<path class="ef-tex" d="${band.d}" style="stroke-width:${Math.min(3.5, Math.max(1.5, band.thickness * 0.18)).toFixed(1)}"/>`
        : '';
    return `<g data-key="b-${esc(band.id)}" style="--c:${color};${esc(css)}"><path class="ef-band" d="${band.area}"/>${tex}</g>`;
  });
  const bars = lay.bars.map(
    (bar) =>
      `<rect class="ef-bar" data-key="r-${esc(bar.id)}" x="${bar.x}" y="${bar.y.toFixed(1)}" width="${bar.w}" height="${bar.h.toFixed(1)}" rx="3" style="--c:${byId.get(bar.id)?.color ?? 'var(--ml-accent)'}"/>`,
  );
  const lastCol = cols.length - 1;
  const lastLabelY = new Map<number, number>();
  const labels = lay.bars.map((bar) => {
    const c = byId.get(bar.id)!;
    const mid = bar.y + bar.h / 2;
    const prev = lastLabelY.get(bar.col);
    // a bar too close to the label above it keeps its tooltip but no label
    if (prev !== undefined && mid - prev < LABEL_SPACING) return '';
    lastLabelY.set(bar.col, mid);
    const p = powerParts(bar.value, cfg.unit, cfg.decimals, locale);
    const side = bar.col === 0 ? 'left' : bar.col === lastCol && lastCol > 0 ? 'right' : 'mid';
    const w = gutter - 8;
    const y = bar.y + bar.h / 2;
    const pos =
      bar.col === 0
        ? `left:0;width:${w}px;align-items:flex-end;text-align:right`
        : side === 'right'
          ? `left:${bar.x + bar.w + 6}px;width:${width - bar.x - bar.w - 6}px`
          : `left:${bar.x + bar.w + 6}px;width:${Math.round(gutter * 0.85)}px;`;
    const entity = c.node?.input?.entity;
    const act = entity && c.node ? ctx.act(c.node.kind, entity) : '';
    return `<div class="ef-slabel${side === 'mid' ? ' mid' : ''}" data-key="s-${esc(bar.id)}" style="${pos};top:${(y - 15).toFixed(1)}px;--c:${c.color}" ${act} data-tip="${esc(`${plainName(c.label)}\n${p.text}`)}"><span class="ef-val" style="${esc(ctx.css('node_value', entity))}">${esc(p.num)}<small>${p.unit}</small></span><span class="ef-name" style="${esc(ctx.css('node_label', entity))}">${c.label}</span></div>`;
  });
  const svg = `<svg class="ef-sankey" viewBox="0 0 ${Math.round(width)} ${Math.round(height)}" aria-hidden="true">${bands.join('')}${bars.join('')}</svg>`;
  return `<div class="ef-stage" style="width:${Math.round(width)}px;height:${Math.round(height)}px">${svg}${labels.join('')}</div>`;
}
