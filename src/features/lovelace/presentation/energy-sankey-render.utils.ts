import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import type {
  PlacedLink,
  PlacedNode,
  SankeyLayout,
} from '@/features/lovelace/domain/lovelace-energy-stats-sankey-layout.utils';
import type { SankeyKind } from '@/features/lovelace/domain/lovelace-energy-stats-sankey.utils';
import type { ElementStyle } from '@/features/lovelace/domain/lovelace-config.model';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import {
  animationOf,
  colorValue,
  styleToSvg,
} from '@/features/lovelace/domain/lovelace-style.utils';
import { ENERGY_COLORS } from '@/features/lovelace/presentation/energy-stats-styles.constants';

// The Sankey diagram as an SVG string: bands (a gradient from the colour of their source to the colour of their target), nodes, labels with value and percent, and a transparent
// hover target per band and node that carries the tooltip and the highlight. Every part is styled through its element: `node` and `band` for all, `node_solar`... for one kind.

export const NODE_ELEMENT: Record<SankeyKind, string> = {
  solar: 'node_solar',
  grid: 'node_grid',
  battery: 'node_battery',
  home: 'node_home',
  export: 'node_export',
  batteryIn: 'node_battery_in',
  device: 'node_device',
  other: 'node_other',
};
const BAND_ELEMENT: Partial<Record<SankeyKind, string>> = {
  solar: 'band_solar',
  grid: 'band_grid',
  battery: 'band_battery',
  device: 'band_device',
  other: 'band_device',
};
const KIND_COLOR: Record<SankeyKind, string> = {
  solar: ENERGY_COLORS.solar,
  grid: ENERGY_COLORS.import,
  battery: ENERGY_COLORS.battery,
  home: ENERGY_COLORS.home,
  export: ENERGY_COLORS.export,
  batteryIn: ENERGY_COLORS.battery,
  device: '',
  other: ENERGY_COLORS.other,
};
export const DEVICE_COLORS = [
  '#ff7a8a',
  '#4cc9f0',
  '#f7b267',
  '#90e0a3',
  '#c77dff',
  '#ffd166',
  '#5eead4',
  '#f28482',
] as const;
const NAME_PX = 11;
const VALUE_PX = 10.5;
const CHAR_EM = 0.56;
const MIN_TWO_LINES = 26;
const MIN_ONE_LINE = 13;
const LABEL_GAP = 8;
const HOME_LABEL_LIFT = 6;

export type SankeyDraw = {
  ctx: CardContext;
  layout: SankeyLayout;
  width: number;
  height: number;
  /** what the shares are of */ supply: number;
  format: (value: number) => string;
  /** the highlighted thing: `n:<node id>` or `l:<source>|<target>`, or '' */ highlight: string;
  /** changes when the picture should draw itself in again (another period) */ drawKey: string;
  showPercent: boolean;
  labelWidth: number;
};

const merged = (ctx: CardContext, ...ids: (string | undefined)[]): ElementStyle =>
  Object.assign({}, ...ids.filter((x): x is string => !!x).map((id) => ctx.style(id)));
const nodeStyle = (ctx: CardContext, kind: SankeyKind): ElementStyle =>
  merged(ctx, 'node', NODE_ELEMENT[kind]);

/** The colour of a node: its element's colour, else the default of its kind (devices take turns in a palette). */
export function nodeColor(
  ctx: CardContext,
  n: Pick<PlacedNode, 'kind' | 'id'>,
  deviceIndex: number,
): string {
  return (
    colorValue(nodeStyle(ctx, n.kind).color) ||
    KIND_COLOR[n.kind] ||
    DEVICE_COLORS[deviceIndex % DEVICE_COLORS.length]
  );
}

const pct = (v: number, of: number): string => {
  if (!(of > 0) || !(v > 0)) return '';
  const p = (v / of) * 100;
  return p < 1 ? '<1%' : `${Math.round(p)}%`;
};

const fit = (text: string, px: number, fontPx: number): string => {
  const max = Math.max(3, Math.floor(px / (fontPx * CHAR_EM)));
  return text.length <= max ? text : `${text.slice(0, Math.max(1, max - 2))}..`;
};

const touches = (l: Pick<PlacedLink, 'source' | 'target'>, id: string): boolean =>
  l.source === id || l.target === id;
function related(
  hl: string,
  links: readonly PlacedLink[],
): { node: (id: string) => boolean; link: (l: PlacedLink) => boolean } {
  if (!hl) return { node: () => true, link: () => true };
  if (hl.startsWith('n:')) {
    const id = hl.slice(2);
    return {
      node: (n) => n === id || links.some((l) => touches(l, id) && touches(l, n)),
      link: (l) => touches(l, id),
    };
  }
  const key = hl.slice(2);
  return {
    node: (n) => links.some((l) => `${l.source}|${l.target}` === key && touches(l, n)),
    link: (l) => `${l.source}|${l.target}` === key,
  };
}

export function sankeyHtml(d: SankeyDraw): string {
  const { ctx, layout } = d;
  const rel = related(d.highlight, layout.links);
  const deviceIndex = new Map(
    layout.nodes.filter((n) => n.kind === 'device').map((n, i) => [n.id, i]),
  );
  const colors = new Map(
    layout.nodes.map((n) => [n.id, nodeColor(ctx, n, deviceIndex.get(n.id) ?? 0)]),
  );
  const byId = new Map(layout.nodes.map((n) => [n.id, n]));
  const inOf = (id: string) => layout.links.filter((l) => l.target === id);
  const outOf = (id: string) => layout.links.filter((l) => l.source === id);
  const nameOf = (id: string) => byId.get(id)?.label ?? id;

  const defs: string[] = [];
  const skips = (l: PlacedLink) =>
    (byId.get(l.target)?.column ?? 0) - (byId.get(l.source)?.column ?? 0) > 1;
  const ordered = [...layout.links].sort((a, b) => Number(skips(b)) - Number(skips(a)));
  const links = ordered
    .map((l, i) => {
      const s = merged(ctx, 'band', BAND_ELEMENT[l.kind]);
      if (s.visible === false) return '';
      const own = colorValue(s.color);
      const from = colors.get(l.source) ?? ENERGY_COLORS.other;
      const to = colors.get(l.target) ?? from;
      const fill = own ? '' : `fill:url(#skg${i})`;
      if (!own)
        defs.push(
          `<linearGradient id="skg${i}" gradientUnits="userSpaceOnUse" x1="${l.x0}" x2="${l.x1}" y1="0" y2="0"><stop offset="0" stop-color="${esc(from)}"/><stop offset="1" stop-color="${esc(to)}"/></linearGradient>`,
        );
      const key = `${l.source}|${l.target}`;
      const tip = [
        `${nameOf(l.source)} to ${nameOf(l.target)}`,
        d.format(l.value),
        pct(l.value, byId.get(l.source)?.value ?? 0) &&
          `${pct(l.value, byId.get(l.source)?.value ?? 0)} of ${nameOf(l.source)}`,
      ]
        .filter(Boolean)
        .join('\n');
      const anim = animationOf(s);
      return `<path class="sk-link${rel.link(l) ? '' : ' dim'} ${anim.cls}" d="${l.path}" data-sl="${esc(key)}" data-tip="${esc(tip)}" data-tip-color="${esc(own || from)}" style="${esc(styleToSvg({ ...s, width: undefined, dash: undefined }, { stroke: from }))};${fill};${anim.style}"/>`;
    })
    .join('');

  const nodes = layout.nodes
    .map((n) => {
      const s = nodeStyle(ctx, n.kind);
      if (s.visible === false) return '';
      const color = colors.get(n.id) ?? ENERGY_COLORS.other;
      const ins = inOf(n.id).map((l) => `${nameOf(l.source)}: ${d.format(l.value)}`);
      const outs = outOf(n.id).map((l) => `${nameOf(l.target)}: ${d.format(l.value)}`);
      const tip = [
        n.label,
        `${d.format(n.value)}${pct(n.value, d.supply) ? ` (${pct(n.value, d.supply)})` : ''}`,
        ...(ins.length ? ['From', ...ins] : []),
        ...(outs.length ? ['To', ...outs] : []),
      ].join('\n');
      const anim = animationOf(s);
      const radius = typeof s.radius === 'number' ? s.radius : 3;
      return `<rect class="sk-node${rel.node(n.id) ? '' : ' dim'} ${anim.cls}" x="${n.x}" y="${n.y.toFixed(1)}" width="${n.w}" height="${n.h.toFixed(1)}" rx="${radius}" data-sn="${esc(n.id)}" data-tip="${esc(tip)}" data-tip-color="${esc(color)}" tabindex="0" role="img" aria-label="${esc(`${n.label}: ${d.format(n.value)}`)}" style="${esc(styleToSvg({ ...s, width: undefined, dash: undefined }, { stroke: color }))};${anim.style}"/>`;
    })
    .join('');

  const nameStyle = esc(styleToSvg(ctx.style('label')));
  const valueStyle = esc(styleToSvg(ctx.style('value')));
  const showLabel = ctx.visible('label');
  const showValue = ctx.visible('value');
  const labels = layout.nodes
    .map((n) => {
      if (!showLabel || nodeStyle(ctx, n.kind).visible === false || n.h < MIN_ONE_LINE) return '';
      const cy = n.y + n.h / 2;
      const home = n.column === 1;
      const left = n.column === 0;
      const x = home ? n.x + n.w / 2 : left ? n.x - LABEL_GAP : n.x + n.w + LABEL_GAP;
      const anchor = home ? 'middle' : left ? 'end' : 'start';
      const room = home ? 140 : d.labelWidth - LABEL_GAP;
      const two = n.h >= MIN_TWO_LINES && showValue;
      const plain = d.format(n.value);
      const full =
        d.showPercent && pct(n.value, d.supply) ? `${plain} ${pct(n.value, d.supply)}` : plain;
      const valueText = full.length * VALUE_PX * CHAR_EM <= room ? full : plain;
      const nameY = home ? n.y - HOME_LABEL_LIFT - VALUE_PX - 3 : two ? cy - 1 : cy + 4;
      const valueY = home ? n.y - HOME_LABEL_LIFT : cy + 11.5;
      const dim = rel.node(n.id) ? '' : ' dim';
      return (
        `<text class="sk-name${dim}" x="${x.toFixed(1)}" y="${nameY.toFixed(1)}" text-anchor="${anchor}" style="${nameStyle}">${esc(fit(n.label, room, NAME_PX))}</text>` +
        (two || (home && showValue)
          ? `<text class="sk-value${dim}" x="${x.toFixed(1)}" y="${valueY.toFixed(1)}" text-anchor="${anchor}" style="${valueStyle}">${esc(fit(valueText, room, VALUE_PX))}</text>`
          : '')
      );
    })
    .join('');

  const reveal = `<clipPath id="skreveal"><rect class="sk-reveal" x="0" y="-20" width="${d.width}" height="${d.height + 40}"/></clipPath>`;
  return (
    `<svg class="sk-svg" viewBox="0 0 ${d.width.toFixed(0)} ${d.height.toFixed(0)}" width="${d.width.toFixed(0)}" height="${d.height.toFixed(0)}" role="group" aria-label="Energy flow from sources through the home to devices">` +
    `<defs>${defs.join('')}</defs>` +
    `<g class="sk-draw" data-key="${esc(d.drawKey)}">${reveal}<g class="sk-links" clip-path="url(#skreveal)">${links}</g></g>${nodes}${labels}</svg>`
  );
}
