import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import { compactNumber } from '@/features/lovelace/domain/lovelace-format.utils';
import type { GaugeModel } from '@/features/lovelace/domain/lovelace-gauge-model.types';
import { levelOffset, wavePath } from '@/features/lovelace/domain/lovelace-gauge-liquid.utils';
import { zoneAt, zoneFractions } from '@/features/lovelace/domain/lovelace-gauge-zones.utils';
import {
  secondaryText,
  svgAt,
  valueSpans,
  widthOf,
} from '@/features/lovelace/presentation/gauge-svg.runtime';

// The two vessels: a thermometer (mercury in a glass tube with a scale) and a tank (liquid with a wave, for water, battery or fuel). The level is a translate of one shape, so it
// animates smoothly; the wave slides sideways at the full tier only.

const GLASS = 'rgb(var(--ml-text-rgb) / .4)';
const TICK = 'rgb(var(--ml-text-rgb) / .45)';
const WAVE = { front: { length: 56, amp: 4.2 }, back: { length: 74, amp: 3.2 } };
const BUBBLES = [
  { x: 78, y: 170, d: 0 },
  { x: 112, y: 150, d: 1.3 },
  { x: 140, y: 175, d: 2.4 },
];

/** The liquid colour: the zone the value is in for the segment and zone modes, else the mode colour. */
const liquidColor = (m: GaugeModel): string =>
  m.mode === 'segments' && m.value !== null
    ? (zoneAt(m.zones, m.value)?.color ?? m.color)
    : m.color;

function gradientDef(m: GaugeModel, y0: number, y1: number): string {
  return m.mode === 'gradient' && m.stops.length
    ? `<linearGradient id="${m.uid}-gr" gradientUnits="userSpaceOnUse" x1="0" y1="${y0}" x2="0" y2="${y1}">${m.stops.map((s) => `<stop offset="${+(s.offset * 100).toFixed(1)}%" stop-color="${esc(s.color)}"/>`).join('')}</linearGradient>`
    : '';
}
const isGradient = (m: GaugeModel): boolean => m.mode === 'gradient' && m.stops.length > 0;

/**
 * The liquid as one level group that slides with the level. A gradient must not slide with it, so in gradient mode the group is a mask and a still rectangle with the
 * gradient shows through it.
 */
function liquidLayer(
  ctx: CardContext,
  m: GaugeModel,
  off: number,
  shape: (fill: string) => string,
  still: { x: number; y: number; w: number; h: number },
  clipId: string,
): string {
  const level = (inner: string) =>
    `<g class="g-lvl g-anim" style="transform:translateY(${off}px)">${inner}</g>`;
  if (!isGradient(m))
    return `<g clip-path="url(#${clipId})">${level(`<g ${svgAt(ctx, 'wave', 'g-liquid', liquidColor(m))}>${shape('')}</g>`)}</g>`;
  const maskId = `${m.uid}-gm`;
  return (
    `<mask id="${maskId}" maskUnits="userSpaceOnUse" x="-20" y="-10" width="270" height="300">${level(`<g class="g-liquid" style="--dc-c:#fff">${shape('')}</g>`)}</mask>` +
    `<g clip-path="url(#${clipId})"><g mask="url(#${maskId})" ${svgAt(ctx, 'wave', '', 'currentColor')}><rect x="${still.x}" y="${still.y}" width="${still.w}" height="${still.h}" style="fill:url(#${m.uid}-gr)"/></g></g>`
  );
}

function markLines(
  ctx: CardContext,
  m: GaugeModel,
  yAt: (f: number) => number,
  x0: number,
  x1: number,
): string {
  return m.marks
    .filter((mk) => mk.value >= m.min && mk.value <= m.max)
    .map((mk) => {
      const y = yAt((mk.value - m.min) / (m.max - m.min));
      const id = mk.kind === 'target' ? 'target' : 'marker';
      const color = mk.color ? `--dc-c:${esc(mk.color)}` : '';
      const tip = `${esc(mk.label ?? (mk.kind === 'target' ? 'Target' : 'Marker'))}\n${mk.value}${m.unit ? ` ${esc(m.unit)}` : ''}`;
      return `<line ${svgAt(ctx, id, `g-mark${mk.kind === 'target' ? ' g-dash' : ''}`, 'currentColor', `stroke-width:2.4;${color}`)} x1="${x0}" x2="${x1}" y1="${y}" y2="${y}" data-tip="${tip}"/>`;
    })
    .join('');
}

function scaleTicks(
  ctx: CardContext,
  m: GaugeModel,
  yAt: (f: number) => number,
  x: number,
  dir: 1 | -1,
): string {
  if (!m.showTicks || !ctx.visible('ticks')) return '';
  const seg = (major: boolean) =>
    m.ticks
      .filter((t) => t.major === major)
      .map((t) => `M${x} ${yAt(t.fraction)}h${dir * (major ? 9 : 5)}`)
      .join('');
  const labels =
    m.showTickLabels && ctx.visible('tick_labels')
      ? `<g ${svgAt(ctx, 'tick_labels', 'g-tl', 'currentColor')} style="text-anchor:${dir === 1 ? 'start' : 'end'}">${m.ticks
          .filter((t) => t.major)
          .map(
            (t) =>
              `<text x="${x + dir * 13}" y="${yAt(t.fraction) + 3}">${esc(compactNumber(t.value))}</text>`,
          )
          .join('')}</g>`
      : '';
  return `<g ${svgAt(ctx, 'ticks', 'g-ticks', TICK)} stroke-width="1.6"><path class="g-major" d="${seg(true)}"/><path class="g-minor" d="${seg(false)}" style="stroke-width:.8"/></g>${labels}`;
}

function zoneStrip(
  ctx: CardContext,
  m: GaugeModel,
  yAt: (f: number) => number,
  x: number,
  w: number,
): string {
  if (!m.zones.length || !ctx.visible('zone')) return '';
  const rects = zoneFractions(m.zones, m.min, m.max)
    .map(
      (z) =>
        `<rect x="${x}" y="${yAt(z.f1)}" width="${w}" height="${Math.max(0.5, yAt(z.f0) - yAt(z.f1))}" style="fill:${esc(z.color)}"/>`,
    )
    .join('');
  return `<g ${svgAt(ctx, 'zone', 'g-zone-fill', 'currentColor')}>${rects}</g>`;
}

function limitLabels(
  ctx: CardContext,
  m: GaugeModel,
  x: number,
  anchor: string,
  yTop: number,
  yBottom: number,
): string {
  if (!m.showLimits || m.showTickLabels || !ctx.visible('limits')) return '';
  return `<g ${svgAt(ctx, 'limits', 'g-lim', 'currentColor')} style="text-anchor:${anchor}"><text x="${x}" y="${yTop + 3}">${esc(compactNumber(m.max))}</text><text x="${x}" y="${yBottom + 3}">${esc(compactNumber(m.min))}</text></g>`;
}

export function thermometerGauge(ctx: CardContext, m: GaugeModel): string {
  const tw = m.thickness ?? widthOf(ctx, 'glass', 26);
  const cx = 70;
  const top = 26;
  const empty = 196;
  const f = m.animated && m.value !== null ? 0 : m.fraction;
  const yAt = (g: number) => +(empty + (top - empty) * g).toFixed(2);
  const bulb = tw * 0.95;
  const clipId = `${m.uid}-c`;
  const tube = `x="${cx - tw / 2}" y="${top - tw / 2}" width="${tw}" height="${empty - top + tw / 2 + 10}" rx="${tw / 2}"`;
  const glass = ctx.visible('glass')
    ? `<g ${svgAt(ctx, 'glass', 'g-glass', GLASS)} fill="none" stroke-width="2.4"><rect ${tube}/><circle cx="${cx}" cy="${empty + 10}" r="${bulb}"/></g><rect class="g-shine" x="${cx - tw / 2 + 4}" y="${top + 4}" width="3" height="${empty - top - 6}" rx="1.5"/>`
    : '';
  const mercury = ctx.visible('wave')
    ? liquidLayer(
        ctx,
        m,
        levelOffset(f, empty - top),
        () =>
          `<rect x="${cx - bulb - 2}" y="${top}" width="${bulb * 2 + 4}" height="${empty - top + bulb * 2 + 30}"/>`,
        { x: cx - bulb - 2, y: top, w: bulb * 2 + 4, h: empty - top + bulb * 2 + 30 },
        clipId,
      )
    : '';
  const strip = zoneStrip(ctx, m, yAt, cx - tw / 2 - 11, 5);
  const value =
    m.showValue && ctx.visible('value')
      ? `<text x="168" y="124" ${svgAt(ctx, 'value', 'g-val', 'currentColor', 'font-size:36px')}>${valueSpans(ctx, m)}</text>`
      : '';
  return (
    `<svg class="g-svg" viewBox="-6 0 232 262" role="img" aria-label="${esc(m.value === null ? '' : `${m.value} ${m.unit}`)}"><defs><clipPath id="${clipId}"><rect ${tube}/><circle cx="${cx}" cy="${empty + 10}" r="${bulb - 1.2}"/></clipPath>${gradientDef(m, empty, top)}</defs>` +
    `<rect class="g-glass-bg" ${tube}/><circle class="g-glass-bg" cx="${cx}" cy="${empty + 10}" r="${bulb}"/>` +
    mercury +
    glass +
    strip +
    scaleTicks(ctx, m, yAt, cx + tw / 2 + 8, 1) +
    markLines(ctx, m, yAt, cx - tw / 2 - 14, cx + tw / 2 + 6) +
    limitLabels(ctx, m, cx + tw / 2 + 28, 'start', top, empty) +
    value +
    secondaryText(ctx, m, 168, 146, 11) +
    `</svg>`
  );
}

export function tankGauge(ctx: CardContext, m: GaugeModel): string {
  const gx = 50;
  const gy = 14;
  const gw = 120;
  const gh = 192;
  const inset = 4;
  const ih = gh - inset * 2;
  const iy = gy + inset;
  const rx = m.rounded ? 22 : 6;
  const f = m.animated && m.value !== null ? 0 : m.fraction;
  const yAt = (g: number) => +(iy + ih * (1 - g)).toFixed(2);
  const clipId = `${m.uid}-c`;
  const off = levelOffset(f, ih);
  const wave = (kind: 'front' | 'back') => {
    const w = WAVE[kind];
    const amp = ctx.visible('wave') && m.value !== null && m.fraction > 0 ? w.amp : 0;
    return `<path class="g-wavepath g-wave-${kind}" d="${wavePath(gw - inset * 2, iy, iy + ih + 40, amp, w.length)}"/>`;
  };
  const bubbles = () =>
    m.fraction > 0.12 && m.value !== null && !isGradient(m)
      ? BUBBLES.map(
          (b) =>
            `<circle class="g-bub" cx="${b.x - gx - inset}" cy="${b.y}" r="${2 + b.d}" style="animation-delay:${b.d}s"/>`,
        ).join('')
      : '';
  const liquid = ctx.visible('wave')
    ? liquidLayer(
        ctx,
        m,
        off,
        () =>
          `<g transform="translate(${gx + inset} 0)">${wave('back')}${wave('front')}${bubbles()}</g>`,
        { x: gx + inset, y: iy, w: gw - inset * 2, h: ih },
        clipId,
      )
    : '';
  const glass = ctx.visible('glass')
    ? `<rect ${svgAt(ctx, 'glass', 'g-glass', GLASS)} x="${gx}" y="${gy}" width="${gw}" height="${gh}" rx="${rx}" fill="none" stroke-width="2.6"/><rect class="g-shine" x="${gx + 9}" y="${gy + 16}" width="4" height="${gh - 44}" rx="2"/>`
    : '';
  const value =
    m.showValue && ctx.visible('value')
      ? `<text x="${gx + gw / 2}" y="${gy + gh / 2 + 10}" ${svgAt(ctx, 'value', 'g-val g-halo', 'currentColor', 'font-size:36px')}>${valueSpans(ctx, m)}</text>`
      : '';
  return (
    `<svg class="g-svg" viewBox="0 0 220 224" role="img" aria-label="${esc(m.value === null ? '' : `${m.value} ${m.unit}`)}"><defs><clipPath id="${clipId}"><rect x="${gx + inset}" y="${iy}" width="${gw - inset * 2}" height="${ih}" rx="${Math.max(2, rx - inset)}"/></clipPath>${gradientDef(m, iy + ih, iy)}</defs>` +
    `<rect class="g-glass-bg" x="${gx}" y="${gy}" width="${gw}" height="${gh}" rx="${rx}"/>` +
    liquid +
    glass +
    zoneStrip(ctx, m, yAt, gx + gw + 8, 5) +
    scaleTicks(ctx, m, yAt, gx - 8, -1) +
    markLines(ctx, m, yAt, gx - 4, gx + gw + 4) +
    limitLabels(ctx, m, gx + gw + 22, 'start', iy, iy + ih) +
    value +
    secondaryText(ctx, m, gx + gw / 2, gy + gh / 2 + 30, 11) +
    `</svg>`
  );
}
