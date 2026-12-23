import type { FlowConfig } from '@/features/lovelace/domain/lovelace-energy-flow-config.utils';
import {
  curveBetween,
  diagramLayout,
  elbowBetween,
  NODE_LABEL_H,
  type Pt,
} from '@/features/lovelace/domain/lovelace-energy-flow-layout.utils';
import { orbitLayout } from '@/features/lovelace/domain/lovelace-energy-flow-orbit.utils';
import {
  orbitMix,
  orbitSeconds,
} from '@/features/lovelace/domain/lovelace-energy-flow-orbit.utils';
import {
  FLOW_STEPS,
  particleDiameter,
} from '@/features/lovelace/domain/lovelace-energy-flow-motion.utils';
import type { Scene, SceneNode } from '@/features/lovelace/domain/lovelace-energy-flow-scene.utils';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import {
  edgeLayers,
  type EdgeDraw,
} from '@/features/lovelace/presentation/energy-flow-edges.utils';
import { nodeColor, nodeHtml } from '@/features/lovelace/presentation/energy-flow-parts.utils';

// The diagram layout (solar on top, grid, home and battery in a row, consumers below, curved flow lines) and the orbit layout (home in the middle, sources on the upper half of
// a ring, consumers on the lower half, dots circling the ring in the colours of the energy mix). Presentation.

export type StageInput = { width: number; minHeight: number; animated: boolean; locale?: string };

const stage = (w: number, h: number, inner: string): string =>
  `<div class="ef-stage" style="width:${Math.round(w)}px;height:${Math.round(h)}px">${inner}</div>`;
const svg = (w: number, h: number, inner: string): string =>
  `<svg class="ef-lines" viewBox="0 0 ${Math.round(w)} ${Math.round(h)}" aria-hidden="true">${inner}</svg>`;

/** The bend of a diagram line: nearly straight between a node and the home, an arc round the home for lines that skip it (grid to battery), outward for solar to the sides. */
function bendOf(cfg: FlowConfig, from: string, to: string): number {
  const k = cfg.curve * 2;
  if (to === 'home' || from === 'home') return 0.1 * k;
  if (from === 'solar' && to === 'grid') return 0.28 * k;
  if (from === 'solar' && to === 'battery') return -0.28 * k;
  if (from === 'grid' && to === 'battery') return 0.6 * k;
  return -0.6 * k;
}

export function diagramHtml(
  ctx: CardContext,
  cfg: FlowConfig,
  scene: Scene,
  s: StageInput,
): string {
  const consumers = scene.nodes.filter((n) =>
    ['ev', 'heat_pump', 'water_heater', 'device'].includes(n.kind),
  );
  const has = (k: string) => scene.nodes.some((n) => n.key === k);
  const layout = diagramLayout({
    width: s.width,
    minHeight: s.minHeight,
    hasSolar: has('solar'),
    hasGrid: has('grid'),
    hasBattery: has('battery'),
    consumers: consumers.length,
  });
  const pos: Record<string, Pt> = {
    solar: layout.solar,
    grid: layout.grid,
    battery: layout.battery,
    home: layout.home,
  };
  consumers.forEach((n, i) => (pos[n.key] = layout.consumers[i]));
  const byKey = new Map(scene.nodes.map((n) => [n.key, n]));
  const isCons = (key: string): boolean => consumers.some((c) => c.key === key);
  const edges: EdgeDraw[] = scene.flows.flatMap((flow) => {
    const from = byKey.get(flow.from);
    const to = byKey.get(flow.to);
    if (!from || !to || !pos[flow.from] || !pos[flow.to]) return [];
    const bus = layout.consumerRows.some((row) => row > 0)
      ? consumers.findIndex((c) => c.key === flow.to)
      : -1;
    if (bus >= 0 && flow.from === 'home') {
      const c = pos[flow.to];
      const h = pos[flow.from];
      const busY = c.y - layout.cr - 12;
      const start: Pt = { x: h.x, y: h.y + layout.r + NODE_LABEL_H + 4 };
      const pts =
        Math.abs(c.x - h.x) < 1
          ? [start, { x: c.x, y: c.y - layout.cr - 3 }]
          : [start, { x: h.x, y: busY }, { x: c.x, y: busY }, { x: c.x, y: c.y - layout.cr - 3 }];
      return [{ flow, from, to, curve: elbowBetween(pts) }];
    }
    const a = pos[flow.from];
    const b = pos[flow.to];
    // a line leaving a node straight down starts below the node's name, not through it
    const down = b.y > a.y + layout.r && Math.abs(b.x - a.x) < layout.r;
    return [
      {
        flow,
        from,
        to,
        curve: curveBetween(
          a,
          b,
          layout.r + (down ? NODE_LABEL_H : 0),
          flow.to === 'home' ? layout.r : isCons(flow.to) ? layout.cr : layout.r,
          bendOf(cfg, flow.from, flow.to),
        ),
      },
    ];
  });
  const layers = edgeLayers(ctx, cfg, scene, edges, s.animated, s.locale);
  const isConsumer = new Set(consumers.map((c) => c.key));
  const nodes = scene.nodes
    .map((n) =>
      nodeHtml(
        ctx,
        cfg,
        scene,
        n,
        { ...pos[n.key], r: isConsumer.has(n.key) ? layout.cr : layout.r },
        s.locale,
      ),
    )
    .join('');
  return stage(
    layout.width,
    layout.height,
    `${svg(layout.width, layout.height, layers.lines)}<div class="ef-particles">${layers.particles}</div>${nodes}`,
  );
}

export function orbitHtml(ctx: CardContext, cfg: FlowConfig, scene: Scene, s: StageInput): string {
  const consumers = scene.nodes.filter((n) =>
    ['ev', 'heat_pump', 'water_heater', 'device'].includes(n.kind),
  );
  const has = (k: string) => scene.nodes.some((n) => n.key === k);
  const L = orbitLayout({
    width: s.width,
    minHeight: s.minHeight,
    hasSolar: has('solar'),
    hasGrid: has('grid'),
    hasBattery: has('battery'),
    consumers: consumers.length,
  });
  const pos: Record<string, Pt> = {
    solar: L.solar,
    grid: L.grid,
    battery: L.battery,
    home: L.center,
  };
  consumers.forEach((n, i) => (pos[n.key] = L.consumers[i]));
  const byKey = new Map(scene.nodes.map((n) => [n.key, n]));
  const radius = (n: SceneNode): number => (n.kind === 'home' ? L.homeR : L.r);
  const k = cfg.curve * 0.2;
  const edges: EdgeDraw[] = scene.hub.flatMap((flow) => {
    const from = byKey.get(flow.from);
    const to = byKey.get(flow.to);
    if (!from || !to || !pos[flow.from] || !pos[flow.to]) return [];
    return [
      {
        flow,
        from,
        to,
        curve: curveBetween(pos[flow.from], pos[flow.to], radius(from), radius(to), k),
      },
    ];
  });
  const layers = edgeLayers(ctx, cfg, scene, edges, s.animated, s.locale);
  const ringSvg = `<circle class="ef-ring-track" cx="${L.center.x.toFixed(1)}" cy="${L.center.y.toFixed(1)}" r="${L.ring.toFixed(1)}"/>`;
  const nodes = scene.nodes
    .map((n) => nodeHtml(ctx, cfg, scene, n, { ...pos[n.key], r: radius(n) }, s.locale))
    .join('');
  return stage(
    L.width,
    L.height,
    `${svg(L.width, L.height, ringSvg + layers.lines)}${orbitDots(ctx, cfg, scene, L.center, L.ring, s.animated)}<div class="ef-particles">${layers.particles}</div>${nodes}`,
  );
}

const ORBIT_DOTS = 12;

/** Dots round the ring, coloured by where the energy comes from, turning with one CSS animation (full tier only). */
function orbitDots(
  ctx: CardContext,
  cfg: FlowConfig,
  scene: Scene,
  c: Pt,
  ring: number,
  animated: boolean,
): string {
  if (
    !animated ||
    !cfg.particles ||
    scene.homeLevel === 0 ||
    cfg.maxParticles === 0 ||
    !ctx.visible('particle')
  )
    return '';
  const b = scene.balance;
  const shares = [
    { key: 'solar', w: Math.min(b.solar?.w ?? 0, b.home.w) },
    { key: 'grid', w: Math.max(0, b.grid?.w ?? 0) },
    { key: 'battery', w: Math.max(0, b.battery?.w ?? 0) },
  ];
  const colors = orbitMix(shares, Math.min(ORBIT_DOTS, cfg.maxParticles));
  if (!colors.length) return '';
  const colorOf = (key: string): string => {
    const n = scene.nodes.find((x) => x.key === key);
    return n ? nodeColor(ctx, n) : 'var(--ml-accent)';
  };
  const dur = orbitSeconds(scene.homeLevel, FLOW_STEPS, cfg.speed);
  const size = particleDiameter(scene.homeLevel, cfg.particleSize) + 1;
  const dots = colors
    .map(
      (key, i) =>
        `<i class="ef-op" data-key="op-${i}" style="--c:${colorOf(key)};--sz:${size}px;transform:rotate(${((i / colors.length) * 360).toFixed(1)}deg) translateX(${ring.toFixed(1)}px)"></i>`,
    )
    .join('');
  return `<div class="ef-orbit" style="left:${(c.x - ring).toFixed(1)}px;top:${(c.y - ring).toFixed(1)}px;width:${(ring * 2).toFixed(1)}px;height:${(ring * 2).toFixed(1)}px;--dur:${dur}s">${dots}</div>`;
}
