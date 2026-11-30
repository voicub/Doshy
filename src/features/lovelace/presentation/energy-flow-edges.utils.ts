import type { FlowConfig } from '@/features/lovelace/domain/lovelace-energy-flow-config.utils';
import type { Curve } from '@/features/lovelace/domain/lovelace-energy-flow-layout.utils';
import {
  capParticles,
  flowLevel,
  lineWidth,
  particleCount,
  particleDelays,
  particleDiameter,
  travelSeconds,
} from '@/features/lovelace/domain/lovelace-energy-flow-motion.utils';
import { powerParts } from '@/features/lovelace/domain/lovelace-energy-flow-format.utils';
import type { Flow } from '@/features/lovelace/domain/lovelace-energy-flow-balance.utils';
import type { Scene, SceneNode } from '@/features/lovelace/domain/lovelace-energy-flow-scene.utils';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import { colorValue, styleToSvg } from '@/features/lovelace/domain/lovelace-style.utils';
import { nodeColor } from '@/features/lovelace/presentation/energy-flow-parts.utils';

// The flow lines of the diagram and orbit layouts: a track and a core line per flow, particles that travel the path (CSS offset-path, full tier only), and static arrows with the
// power in watts when nothing animates. Presentation: it builds SVG and HTML text.

export type EdgeDraw = { flow: Flow; curve: Curve; from: SceneNode; to: SceneNode };

const PER_FLOW_CAP = 10;
const RAD = 180 / Math.PI;

/** The node that stands for a flow in rules and tooltips: the source, or for a flow out of the home the node it feeds. */
const edgeEntity = (e: EdgeDraw): string | undefined =>
  (e.from.kind === 'home' ? e.to.input?.entity : e.from.input?.entity) ?? e.to.input?.entity;

export type EdgeLayers = { lines: string; particles: string };

export function edgeLayers(
  ctx: CardContext,
  cfg: FlowConfig,
  scene: Scene,
  edges: readonly EdgeDraw[],
  animated: boolean,
  locale?: string,
): EdgeLayers {
  const levels = edges.map((e) => flowLevel(e.flow.w, scene.reference, cfg.idleW));
  const moving = animated && cfg.particles;
  const wanted = edges.map((e, i) =>
    moving && levels[i] > 0 && ctx.visible('particle', edgeEntity(e))
      ? particleCount(levels[i], e.curve.length, cfg.density, PER_FLOW_CAP)
      : 0,
  );
  const counts = capParticles(wanted, cfg.maxParticles);
  const showValues = cfg.edgeValues === 'always' || (cfg.edgeValues === 'auto' && !moving);
  const lines: string[] = [];
  const particles: string[] = [];
  edges.forEach((e, i) => {
    const level = levels[i];
    const entity = edgeEntity(e);
    const style = ctx.style('edge', entity);
    if (style.visible === false) return;
    const color = style.color ? colorValue(style.color) : nodeColor(ctx, e.from);
    const w = typeof style.width === 'number' ? style.width : lineWidth(level);
    const css = styleToSvg({ ...style, width: undefined }, { stroke: color });
    const common = `data-key="e-${esc(e.flow.id)}" style="--c:${color};--w:${w};${esc(css)}"`;
    lines.push(`<path class="ef-track${level === 0 ? ' idle' : ''}" ${common} d="${e.curve.d}"/>`);
    if (level === 0) return;
    lines.push(
      `<path class="ef-core" data-key="c-${esc(e.flow.id)}" style="--c:${color};--w:${w};${esc(css)}" d="${e.curve.d}"/>`,
    );
    if (!moving) {
      const a = e.curve.at(0.74);
      const deg = e.curve.angle * RAD;
      lines.push(
        `<g data-key="a-${esc(e.flow.id)}" transform="translate(${a.x.toFixed(1)} ${a.y.toFixed(1)}) rotate(${deg.toFixed(1)})" style="--c:${color};${esc(css)}"><path class="ef-arrow" d="M-5 -5L3 0L-5 5"/></g>`,
      );
    }
    if (showValues) {
      const p = powerParts(e.flow.w, cfg.unit, cfg.decimals, locale);
      const m = e.curve.mid;
      lines.push(
        `<text class="ef-elabel" data-key="l-${esc(e.flow.id)}" x="${m.x.toFixed(1)}" y="${m.y.toFixed(1)}">${esc(p.text)}</text>`,
      );
    }
    const n = counts[i];
    if (!n) return;
    const ps = ctx.style('particle', entity);
    const dur = travelSeconds(level, e.curve.length, cfg.speed);
    const size =
      typeof ps.width === 'number'
        ? ps.width
        : typeof ps.size === 'number'
          ? ps.size
          : particleDiameter(level, cfg.particleSize);
    const pc = ps.color ? colorValue(ps.color) : color;
    const glow =
      typeof ps.glow === 'number' ? `;box-shadow:0 0 ${(ps.glow * 0.3).toFixed(1)}px ${pc}` : '';
    const po = typeof ps.opacity === 'number' ? `;--po:${ps.opacity}` : '';
    particleDelays(n, dur).forEach((delay, k) => {
      particles.push(
        `<i class="ef-p" data-key="p-${esc(e.flow.id)}-${k}" style="offset-path:path('${e.curve.d}');--dur:${dur}s;--sz:${size}px;--c:${pc};animation-delay:${delay}s${glow}${po}"></i>`,
      );
    });
  });
  return { lines: lines.join(''), particles: particles.join('') };
}
