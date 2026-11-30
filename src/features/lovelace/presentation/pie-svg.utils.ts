import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { esc, cx } from '@/features/lovelace/domain/lovelace-html.utils';
import {
  arcPath,
  explodeVector,
  fitsInside,
  labelAnchor,
  polar,
} from '@/features/lovelace/domain/lovelace-shape-pie.utils';
import type { PieScene, PieSlice } from '@/features/lovelace/domain/lovelace-shape-pie-scene.utils';
import { percentText, valueText } from '@/features/lovelace/domain/lovelace-shape-rows.utils';
import { colorValue } from '@/features/lovelace/domain/lovelace-style.utils';
import { svgStyle, tipOf } from '@/features/lovelace/presentation/shape-common.runtime';
import { shade } from '@/features/lovelace/domain/lovelace-shape-palette.utils';

// The SVG of the pie card: track, slices (with explode, gradient, tooltip), labels with leader lines and the sweep mask for the draw-in. Strings only; the card patches them in.

export type PieDraw = {
  ctx: CardContext;
  scene: PieScene;
  geom: { w: number; h: number; cx: number; cy: number; radius: number };
  variant: string;
  colorOf: (s: PieSlice) => string;
  selected: string | null;
  explode: number;
  labels: 'outside' | 'inside' | 'none';
  content: 'percent' | 'value' | 'name' | 'name_percent';
  minPercent: number;
  decimals?: number;
  locale?: string;
  /** the corner radius in px (the stroke that rounds slices is twice that) */ corner: number;
};

const LABEL_CHARS = 14;
const GLYPH = 6.4;
const clip = (t: string): string =>
  t.length > LABEL_CHARS ? `${t.slice(0, LABEL_CHARS - 1)}...` : t;

function labelText(s: PieSlice, d: PieDraw): string {
  const pct = percentText(s.frac, d.locale);
  const val = valueText(s.item.value, s.item.unit, d.decimals, d.locale);
  if (d.content === 'value') return val;
  if (d.content === 'name') return clip(s.item.name);
  if (d.content === 'name_percent') return `${clip(s.item.name)} ${pct}`;
  return pct;
}

const elementOf = (s: PieSlice, d: PieDraw): string =>
  d.variant === 'sunburst' && s.ring === 1 ? 'group_slice' : 'slice';

function sliceTip(s: PieSlice, d: PieDraw): string {
  const val = valueText(s.item.value, s.item.unit, d.decimals, d.locale);
  const names = s.item.mergedNames?.slice(0, 6).join(', ');
  const group = d.variant === 'sunburst' && s.ring === 2 ? s.item.group : undefined;
  return tipOf(
    s.item.name,
    `${val} (${percentText(s.frac, d.locale)})`,
    group ? `in ${group}` : undefined,
    names ? `${names}${(s.item.mergedNames?.length ?? 0) > 6 ? ' ...' : ''}` : undefined,
  );
}

function sliceSvg(s: PieSlice, i: number, d: PieDraw): string {
  const { ctx } = d;
  const el = elementOf(s, d);
  const entity = s.item.entity;
  const color = d.colorOf(s);
  const st = ctx.style(el, entity);
  if (st.visible === false) return '';
  const picked = d.selected === s.key;
  const dim = d.selected !== null && !picked;
  const grad = st.gradient ? `url(#pg-${i})` : '';
  const move = picked && d.explode > 0 ? explodeVector(s.mid, d.explode) : null;
  const w = st.width === undefined ? `stroke-width:${d.corner * 2};` : '';
  const style = `${w}${svgStyle(ctx, el, entity, color)}${grad ? `;fill:${grad};stroke:${grad}` : ''}${move ? `;transform:translate(${move.dx}px,${move.dy}px)` : ''}`;
  const act = entity ? ` ${ctx.act(el, entity)}` : ` role="button" tabindex="0"`;
  return `<path data-key="${esc(s.key)}" data-slice="${esc(s.key)}"${act} aria-label="${esc(`${s.item.name}, ${percentText(s.frac, d.locale)}`)}" class="${cx('pie-slice', picked && 'picked', dim && 'dim', ctx.anim(el, entity))}" d="${s.d}" style="${esc(style)}" data-tip="${sliceTip(s, d)}" data-tip-color="${esc(color)}" fill-rule="evenodd"></path>`;
}

function gradients(d: PieDraw): string {
  return d.scene.slices
    .map((s, i) => {
      const st = d.ctx.style(elementOf(s, d), s.item.entity);
      if (!st.gradient) return '';
      const c = d.colorOf(s);
      const to = st.gradient_to ? colorValue(st.gradient_to) : shade(c, 0.4);
      const from = Math.max(0, Math.min(0.95, s.r0 / s.r1));
      return `<radialGradient id="pg-${i}" gradientUnits="userSpaceOnUse" cx="${d.geom.cx}" cy="${d.geom.cy}" r="${s.r1}"><stop offset="${from}" stop-color="${esc(c)}"/><stop offset="1" stop-color="${esc(to)}"/></radialGradient>`;
    })
    .join('');
}

function labelSvg(s: PieSlice, d: PieDraw): string {
  const { ctx, geom } = d;
  if (d.labels === 'none' || !ctx.visible('label', s.item.entity)) return '';
  if (s.frac * 100 < d.minPercent) return '';
  if (d.variant === 'sunburst' && s.ring === 1 && d.labels === 'outside') return '';
  const text = labelText(s, d);
  const st = svgStyle(ctx, 'label', s.item.entity, 'currentColor');
  const inside = d.labels === 'inside' || (d.variant === 'sunburst' && s.ring === 1);
  if (inside) {
    const r = (s.r0 + s.r1) / 2;
    const txt = d.variant === 'sunburst' && s.ring === 1 ? clip(s.item.name) : text;
    if (!fitsInside(s.a0, s.a1, r, txt.length * GLYPH) && !(d.variant === 'rose')) return '';
    if (s.r1 - s.r0 < 14) return '';
    const p = polar(geom.cx, geom.cy, r, s.mid);
    return `<text class="pie-label inside" data-key="${esc(`l:${s.key}`)}" x="${p.x.toFixed(1)}" y="${p.y.toFixed(1)}" text-anchor="middle" dominant-baseline="central" style="${esc(st)}">${esc(txt)}</text>`;
  }
  const rr = s.r1;
  const a = polar(geom.cx, geom.cy, rr + 2, s.mid);
  const b = polar(geom.cx, geom.cy, rr + 9, s.mid);
  const t = polar(geom.cx, geom.cy, rr + 13, s.mid);
  const anchor = labelAnchor(s.mid);
  const dy = anchor === 'middle' ? (Math.cos(s.mid) > 0 ? -2 : 10) : 4;
  const line = ctx.visible('label_line', s.item.entity)
    ? `<path class="pie-leader" d="M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}" style="${esc(svgStyle(ctx, 'label_line', s.item.entity, 'currentColor'))}"></path>`
    : '';
  return `${line}<text class="pie-label" data-key="${esc(`l:${s.key}`)}" x="${t.x.toFixed(1)}" y="${(t.y + dy).toFixed(1)}" text-anchor="${anchor}" style="${esc(st)}">${esc(text)}</text>`;
}

/** The track behind the slices: a ring (donut, half, sunburst), the guide circles of a rose, nothing for a plain pie. */
function trackSvg(d: PieDraw): string {
  const { ctx, scene, geom } = d;
  if (!ctx.visible('track') || d.variant === 'pie') return '';
  const style = esc(svgStyle(ctx, 'track', undefined, 'currentColor'));
  if (d.variant === 'rose') {
    return [1 / 3, 2 / 3, 1]
      .map(
        (f) =>
          `<circle class="pie-guide" cx="${geom.cx}" cy="${geom.cy}" r="${(scene.hole + (geom.radius - scene.hole) * f).toFixed(1)}" style="${style}"></circle>`,
      )
      .join('');
  }
  const r1 = geom.radius;
  return `<path class="pie-track" d="${arcPath(geom.cx, geom.cy, scene.hole, r1, scene.start, scene.start + scene.sweep)}" fill-rule="evenodd" style="${style}"></path>`;
}

export function pieSvg(d: PieDraw, aria: string): string {
  const { geom, scene } = d;
  const order = [
    ...scene.slices.filter((s) => s.ring === 1),
    ...scene.slices.filter((s) => s.ring === 2),
  ];
  const sweepDeg = (scene.start * 180) / Math.PI - 90;
  const mask = `<mask id="pm" maskUnits="userSpaceOnUse" x="0" y="0" width="${geom.w}" height="${geom.h}"><circle class="pie-sweep" cx="${geom.cx}" cy="${geom.cy}" r="${(geom.radius * 0.75).toFixed(1)}" pathLength="1" transform="rotate(${sweepDeg.toFixed(1)} ${geom.cx} ${geom.cy})" fill="none" stroke="#fff" stroke-width="${(geom.radius * 1.6).toFixed(1)}"></circle></mask>`;
  const ordered = { ...d, scene: { ...scene, slices: order } };
  const slices = order.map((s, i) => sliceSvg(s, i, ordered)).join('');
  const labels = order.map((s) => labelSvg(s, d)).join('');
  const first = order[0];
  const cap =
    d.variant === 'pie' && first
      ? `<circle class="pie-cap" cx="${geom.cx}" cy="${geom.cy}" r="${Math.max(4, d.corner + 3).toFixed(1)}" style="fill:${esc(d.colorOf(first))}"></circle>`
      : '';
  return `<svg class="sh-svg pie-svg ${d.variant}" viewBox="0 0 ${geom.w} ${geom.h}" role="img" aria-label="${esc(aria)}"><defs>${mask}${gradients(ordered)}</defs>${trackSvg(d)}<g mask="url(#pm)">${slices}${cap}</g><g class="pie-labels">${labels}</g></svg>`;
}
