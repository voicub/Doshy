import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import {
  COMFORT_COLORS,
  COMFORT_WORDS,
  type Comfort,
  type ComfortBand,
  type HumidifierModel,
  type HumidifierTone,
} from '@/features/lovelace/domain/lovelace-humidifier.utils';
import {
  DIAL_CENTER,
  DIAL_RADIUS,
  DIAL_VIEWBOX,
  dialArcPath,
  dialShape,
  type DialValues,
} from '@/features/lovelace/domain/lovelace-home-dial.utils';
import { dialFraction } from '@/features/lovelace/domain/look.adapter';
import { svgAt } from '@/features/lovelace/presentation/lovelace-home-dial.runtime';

// The markup of the humidity dial: the ring (ticks, track, the comfort band, the filled arc up to the target, the needle of the reading, the handle), the centre (status, target, reading)
// and the plus and minus buttons, and the live update while dragging. The geometry and the look of the ring are the climate dial's (lovelace-home-dial.*).

export type HumidityDialView = {
  model: HumidifierModel;
  tone: HumidifierTone;
  /** the target on show: the value just set until the device reports it */ target: number | null;
  band: ComfortBand | null;
  comfort: Comfort | null;
  showCurrent: boolean;
  showSteps: boolean;
};

const HANDLE_R = 13;
const TICK_R = 78;
const BAND_R = 85;
const ICON_MINUS =
  '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 12h14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
const ICON_PLUS =
  '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 12h14M12 5v14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';

/** The values the ring draws: no target (so no filled arc and no handle) while the dial is not adjustable. */
const dialValues = (v: HumidityDialView): DialValues => ({
  min: v.model.min,
  max: v.model.max,
  target: v.model.adjustable ? v.target : null,
  low: null,
  high: null,
  current: v.model.current,
});

export const percentText = (v: number | null, decimals = 0): string =>
  v === null || !Number.isFinite(v) ? '--' : `${v.toFixed(decimals)}`;

function ringMarkup(ctx: CardContext, v: HumidityDialView): string {
  const m = v.model;
  const shape = dialShape(dialValues(v));
  const track = `<path ${svgAt(ctx, 'dial', 'd-track')} d="${shape.track}"/>`;
  const ticks = `<path class="d-ticks" d="${dialArcPath(0, 1, TICK_R)}"/>`;
  const band =
    v.band && ctx.visible('band')
      ? `<path ${svgAt(ctx, 'band', 'd-band', { stroke: COMFORT_COLORS.ok })} d="${dialArcPath(dialFraction(v.band[0], m.min, m.max), dialFraction(v.band[1], m.min, m.max), BAND_R)}"/>`
      : '';
  const progress =
    shape.progress && ctx.visible('progress')
      ? `<path ${svgAt(ctx, 'progress', 'd-progress')} data-d="progress" d="${shape.progress}"/>`
      : '';
  const n = shape.marker;
  const needle =
    n && v.showCurrent && ctx.visible('marker')
      ? `<line ${svgAt(ctx, 'marker', 'd-marker')} x1="${DIAL_CENTER + DIAL_RADIUS - 13}" y1="${DIAL_CENTER}" x2="${DIAL_CENTER + DIAL_RADIUS + 13}" y2="${DIAL_CENTER}" transform="rotate(${n.angle.toFixed(2)} ${DIAL_CENTER} ${DIAL_CENTER})"/>`
      : '';
  const handle = ctx.visible('handle')
    ? shape.handles
        .map(
          (h) =>
            `<circle ${svgAt(ctx, 'handle', 'd-handle')} data-h="target" cx="${h.x}" cy="${h.y}" r="${HANDLE_R}"/>`,
        )
        .join('')
    : '';
  return `<svg class="dial-svg" viewBox="0 0 ${DIAL_VIEWBOX} ${DIAL_VIEWBOX}" aria-hidden="true">${ticks}${track}${band}${progress}${needle}${handle}</svg>`;
}

/** The reading line under the target: `Now 44 %` and, when the card shows the comfort word, the word. */
export function nowLine(ctx: CardContext, v: HumidityDialView): string {
  const cur = v.model.current;
  if (cur === null || !v.showCurrent || !ctx.visible('current')) return '';
  return `<div ${ctx.at('current', 'd-now')}>${ctx.text('current', `Now ${percentText(cur)} %`)}</div>`;
}

export function comfortChip(ctx: CardContext, v: HumidityDialView): string {
  if (!v.comfort || !ctx.visible('comfort')) return '';
  return `<span ${ctx.at('comfort', 'hm-comfort')} style="--cc:${COMFORT_COLORS[v.comfort]}"><i class="hm-dot" aria-hidden="true"></i>${ctx.text('comfort', COMFORT_WORDS[v.comfort])}</span>`;
}

function centerMarkup(ctx: CardContext, v: HumidityDialView): string {
  const m = v.model;
  const status = ctx.visible('status')
    ? `<div ${ctx.at('status', 'd-status')}>${ctx.text('status', v.tone.label)}</div>`
    : '';
  if (m.gone) return `<div class="dial-c">${status}</div>`;
  const now = nowLine(ctx, v);
  if (!m.on)
    return `<div class="dial-c"><div ${ctx.at('target', 'd-target off')}>Off</div>${now}</div>`;
  const shown = v.target ?? m.current;
  const custom = ctx.style('target').text;
  const number = custom
    ? ctx.text('target', '')
    : `<span data-v="target">${percentText(shown)}</span><small class="hm-pct">%</small>`;
  return `<div class="dial-c">${status}<div ${ctx.at('target', 'd-target')}>${number}</div>${now}</div>`;
}

function stepButtons(ctx: CardContext, v: HumidityDialView): string {
  if (!v.showSteps || !ctx.visible('step')) return '';
  const off = v.model.adjustable ? '' : ' disabled';
  const btn = (dir: -1 | 1, label: string, icon: string) =>
    `<button type="button" ${ctx.at('step', 'd-step')} data-step="${dir}" aria-label="${label}"${off}>${icon}</button>`;
  return `<div class="dial-steps">${btn(-1, 'Lower the target humidity', ICON_MINUS)}${btn(1, 'Raise the target humidity', ICON_PLUS)}</div>`;
}

/** The whole dial: aura, ring, centre and step buttons, as one focusable slider. */
export function humidityDialMarkup(ctx: CardContext, v: HumidityDialView, aura: boolean): string {
  const m = v.model;
  const tone = v.tone.color ?? 'var(--dc-accent)';
  const slider = m.adjustable
    ? `role="slider" aria-label="Target humidity" aria-valuemin="${m.min}" aria-valuemax="${m.max}" aria-valuenow="${v.target ?? ''}" aria-valuetext="${esc(`${percentText(v.target)} percent`)}"`
    : 'role="img" aria-label="Humidity"';
  const glow =
    aura && ctx.visible('aura')
      ? `<div ${ctx.at('aura', `aura${v.tone.active ? ' active' : ''}`)}></div>`
      : '';
  const ring = m.adjustable ? '<div class="dial-ring"></div>' : '';
  return `<div class="dial${m.adjustable ? ' live' : ''}" style="--tone:${tone}"><div class="dial-face" data-act="dial" tabindex="0" ${slider}${m.adjustable ? ' data-drag' : ''}>${glow}${ringMarkup(ctx, v)}${ring}${centerMarkup(ctx, v)}</div>${stepButtons(ctx, v)}</div>`;
}

/** While dragging: set the handle, the filled arc and the number on the live nodes (the card does not repaint then). */
export function paintHumidity(root: ParentNode, values: DialValues): void {
  const shape = dialShape(values);
  root.querySelector('[data-d="progress"]')?.setAttribute('d', shape.progress);
  const h = shape.handles[0];
  const c = root.querySelector('[data-h="target"]');
  if (h) {
    c?.setAttribute('cx', String(h.x));
    c?.setAttribute('cy', String(h.y));
  }
  const text = root.querySelector('[data-v="target"]');
  if (text) text.textContent = percentText(values.target);
}
