import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import {
  angleAt,
  ARC_SHAPES,
  arcPath,
  dashOffset,
  needlePath,
  polar,
  tickSegment,
  type ArcShape,
} from '@/features/lovelace/domain/lovelace-gauge-arc.utils';
import { compactNumber } from '@/features/lovelace/domain/lovelace-format.utils';
import type { GaugeMark, GaugeModel } from '@/features/lovelace/domain/lovelace-gauge-model.types';
import {
  colorAtFraction,
  zoneFractions,
} from '@/features/lovelace/domain/lovelace-gauge-zones.utils';
import {
  secondaryText,
  svgAt,
  valueSpans,
  widthOf,
} from '@/features/lovelace/presentation/gauge-svg.runtime';

// The three arc gauges: radial (270 degrees), speedometer and half (180 degrees). One 200 unit wide drawing that scales to the card.

const CX = 100;
const CY = 100;
const GRADIENT_STEPS = 64;
const TRACK = 'rgb(var(--ml-text-rgb) / .12)';
const TICK = 'rgb(var(--ml-text-rgb) / .45)';

type Layout = {
  vbH: number;
  r: number;
  thick: number;
  valueY: number;
  valueSize: number;
  secY: number;
};

function layoutOf(style: string, needle: boolean): Layout {
  if (style === 'radial')
    return needle
      ? { vbH: 184, r: 78, thick: 14, valueY: 150, valueSize: 28, secY: 169 }
      : { vbH: 170, r: 78, thick: 14, valueY: 112, valueSize: 40, secY: 138 };
  const thick = style === 'half' ? 16 : 12;
  return needle
    ? { vbH: 154, r: 82, thick, valueY: 130, valueSize: 26, secY: 148 }
    : { vbH: 132, r: 82, thick, valueY: 94, valueSize: 38, secY: 122 };
}

const tip = (m: GaugeModel, label: string, value: number): string =>
  `${esc(label)}\n${esc(Number.isFinite(value) ? `${value}${m.unit ? ` ${m.unit}` : ''}` : '')}`;

function markShape(
  ctx: CardContext,
  m: GaugeModel,
  mk: GaugeMark,
  shape: ArcShape,
  r: number,
  thick: number,
): string {
  const f = (mk.value - m.min) / (m.max - m.min);
  if (!(f >= 0 && f <= 1)) return '';
  const a = angleAt(f, shape);
  const label = mk.label ?? (mk.kind === 'target' ? 'Target' : 'Marker');
  const data = `data-tip="${tip(m, label, mk.value)}" ${mk.color ? `data-tip-color="${esc(mk.color)}"` : ''}`;
  const id = mk.kind === 'target' ? 'target' : 'marker';
  const color = mk.color ? `--dc-c:${esc(mk.color)}` : '';
  if (mk.kind === 'extreme') {
    const tip0 = polar(CX, CY, r + thick / 2 + 1, a);
    const l = polar(CX, CY, r + thick / 2 + 10, a - 3.4);
    const rt = polar(CX, CY, r + thick / 2 + 10, a + 3.4);
    return `<path ${svgAt(ctx, id, 'g-mark g-tri', 'currentColor', color)} d="M${tip0.x} ${tip0.y}L${l.x} ${l.y}L${rt.x} ${rt.y}Z" ${data}/>`;
  }
  const s = tickSegment(CX, CY, r + thick / 2 + 4, thick + 8, a);
  return `<line ${svgAt(ctx, id, 'g-mark', 'currentColor', `stroke-width:2.6;${color}`)} x1="${s.x1}" y1="${s.y1}" x2="${s.x2}" y2="${s.y2}" ${data}/>`;
}

function ticksSvg(
  ctx: CardContext,
  m: GaugeModel,
  shape: ArcShape,
  r: number,
  thick: number,
): string {
  if (!m.showTicks || !m.ticks.length || !ctx.visible('ticks')) return '';
  const ro = r - thick / 2 - 5;
  const seg = (major: boolean) =>
    m.ticks
      .filter((t) => t.major === major)
      .map((t) => {
        const s = tickSegment(CX, CY, ro, major ? 9 : 5, angleAt(t.fraction, shape));
        return `M${s.x1} ${s.y1}L${s.x2} ${s.y2}`;
      })
      .join('');
  const minor = seg(false);
  return `<g ${svgAt(ctx, 'ticks', 'g-ticks', TICK)}><path class="g-major" d="${seg(true)}"/>${minor ? `<path class="g-minor" d="${minor}"/>` : ''}</g>`;
}

function tickLabelsSvg(
  ctx: CardContext,
  m: GaugeModel,
  shape: ArcShape,
  r: number,
  thick: number,
): string {
  if (!m.showTickLabels || !ctx.visible('tick_labels')) return '';
  const rl = r - thick / 2 - (m.showTicks ? 24 : 12);
  const texts = m.ticks
    .filter((t) => t.major)
    .map((t) => {
      const p = polar(CX, CY, rl, angleAt(t.fraction, shape));
      return `<text x="${p.x}" y="${p.y + 3}">${esc(compactNumber(t.value))}</text>`;
    })
    .join('');
  return `<g ${svgAt(ctx, 'tick_labels', 'g-tl', 'currentColor')}>${texts}</g>`;
}

function arcSvg(
  ctx: CardContext,
  m: GaugeModel,
  shape: ArcShape,
  d: string,
  r: number,
  thick: number,
  f: number,
): string {
  if (m.mode === 'segments' && m.zones.length) return '';
  const cap = m.rounded ? 'round' : 'butt';
  const empty = f <= 0 || m.value === null;
  const dash = `pathLength="100" stroke-dasharray="100 200" stroke-dashoffset="${dashOffset(f)}"`;
  if (m.mode === 'gradient' && m.stops.length) {
    const mask = `${m.uid}-m`;
    const segs = Array.from({ length: GRADIENT_STEPS }, (_, i) => {
      const f0 = i / GRADIENT_STEPS;
      const f1 = (i + 1.4) / GRADIENT_STEPS;
      return `<path d="${arcPath(CX, CY, r, angleAt(f0, shape), angleAt(Math.min(1, f1), shape))}" style="stroke:${esc(colorAtFraction(m.stops, (i + 0.5) / GRADIENT_STEPS))}"/>`;
    }).join('');
    return (
      `<mask id="${mask}" maskUnits="userSpaceOnUse" x="-10" y="-10" width="220" height="260"><path class="g-fill g-anim" d="${d}" fill="none" stroke="#fff" stroke-width="${thick + 2}" stroke-linecap="${cap}" ${dash}/></mask>` +
      `<g mask="url(#${mask})" ${svgAt(ctx, 'arc', `g-arc-g${empty ? ' g-empty' : ''}`, 'currentColor')} stroke-width="${thick}" fill="none" stroke-linecap="butt">${segs}</g>`
    );
  }
  return `<path ${svgAt(ctx, 'arc', `g-arc g-anim${empty ? ' g-empty' : ''}`, m.color)} d="${d}" fill="none" stroke-width="${thick}" stroke-linecap="${cap}" ${dash}/>`;
}

function zonesSvg(
  ctx: CardContext,
  m: GaugeModel,
  shape: ArcShape,
  r: number,
  thick: number,
  f: number,
): string {
  if (!m.zones.length || !ctx.visible('zone')) return '';
  const segments = m.mode === 'segments';
  const radius = segments ? r : r + thick / 2 + 5;
  const gap = segments ? 0.8 : 0.4;
  const paths = zoneFractions(m.zones, m.min, m.max)
    .map(
      (z) =>
        `<path d="${arcPath(CX, CY, radius, angleAt(z.f0, shape) + gap, angleAt(z.f1, shape) - gap)}" style="stroke:${esc(z.color)};${segments ? `opacity:${m.value !== null && z.f0 < f ? 1 : 0.32}` : ''}"/>`,
    )
    .join('');
  return `<g ${svgAt(ctx, 'zone', `g-zone${segments ? ' g-anim' : ''}`, 'currentColor')} fill="none" stroke-width="${segments ? thick : 3}" stroke-linecap="${segments && m.rounded && m.zones.length === 1 ? 'round' : 'butt'}">${paths}</g>`;
}

function needleSvg(
  ctx: CardContext,
  m: GaugeModel,
  shape: ArcShape,
  r: number,
  thick: number,
  f: number,
): string {
  const len = r - thick / 2 - (m.showTicks ? 17 : 8);
  const angle = +angleAt(f, shape).toFixed(2);
  const hub = widthOf(ctx, 'hub', 8);
  if (!m.needle) {
    if (m.mode !== 'segments' || m.value === null) return '';
    return `<g class="g-rot g-anim" style="transform:rotate(${angle}deg)"><circle ${svgAt(ctx, 'needle', 'g-pip', 'currentColor')} cx="${CX}" cy="${CY - r}" r="${thick / 2 + 2.5}"/></g>`;
  }
  return (
    `<g class="g-rot g-anim${m.value === null ? ' g-dim' : ''}" style="transform:rotate(${angle}deg)"><path ${svgAt(ctx, 'needle', 'g-needle', m.color)} d="${needlePath(CX, CY, len, 6, 14)}"/></g>` +
    `<circle ${svgAt(ctx, 'hub', 'g-hub', 'var(--dc-accent)')} cx="${CX}" cy="${CY}" r="${hub}"/><circle class="g-hub-dot" cx="${CX}" cy="${CY}" r="${Math.max(1.5, hub / 3)}"/>`
  );
}

function limitsSvg(
  ctx: CardContext,
  m: GaugeModel,
  shape: ArcShape,
  r: number,
  thick: number,
): string {
  if (!m.showLimits || !ctx.visible('limits')) return '';
  const a = polar(CX, CY, r, shape.start);
  const b = polar(CX, CY, r, shape.start + shape.sweep);
  const dy = thick / 2 + 11;
  return `<g ${svgAt(ctx, 'limits', 'g-lim', 'currentColor')}><text x="${a.x}" y="${a.y + dy}">${esc(compactNumber(m.min))}</text><text x="${b.x}" y="${b.y + dy}">${esc(compactNumber(m.max))}</text></g>`;
}

export function radialGauge(ctx: CardContext, m: GaugeModel): string {
  const shape =
    ARC_SHAPES[
      m.style === 'radial' || m.style === 'speedometer' || m.style === 'half' ? m.style : 'radial'
    ];
  const lay = layoutOf(m.style, m.needle);
  const thick = m.thickness ?? widthOf(ctx, 'arc', lay.thick);
  const r = lay.r;
  const f = m.animated && m.value !== null ? 0 : m.fraction;
  const d = arcPath(CX, CY, r, shape.start, shape.start + shape.sweep);
  const trackW = widthOf(ctx, 'track', thick);
  const track = `<path ${svgAt(ctx, 'track', 'g-track', TRACK)} d="${d}" fill="none" stroke-width="${trackW}" stroke-linecap="${m.rounded ? 'round' : 'butt'}"/>`;
  const value =
    m.showValue && ctx.visible('value')
      ? `<text x="${CX}" y="${lay.valueY}" ${svgAt(ctx, 'value', 'g-val', m.mode === 'zone' ? m.color : 'currentColor', `font-size:${lay.valueSize}px`)}>${valueSpans(ctx, m)}</text>`
      : '';
  const marks = m.marks.map((mk) => markShape(ctx, m, mk, shape, r, thick)).join('');
  return (
    `<svg class="g-svg" viewBox="-10 -10 220 ${lay.vbH + 14}" role="img" aria-label="${esc(m.value === null ? '' : `${m.value} ${m.unit}`)}">` +
    track +
    zonesSvg(ctx, m, shape, r, thick, f) +
    arcSvg(ctx, m, shape, d, r, thick, f) +
    ticksSvg(ctx, m, shape, r, thick) +
    tickLabelsSvg(ctx, m, shape, r, thick) +
    marks +
    needleSvg(ctx, m, shape, r, thick, f) +
    limitsSvg(ctx, m, shape, r, thick) +
    value +
    secondaryText(ctx, m, CX, lay.secY, 11) +
    `</svg>`
  );
}
