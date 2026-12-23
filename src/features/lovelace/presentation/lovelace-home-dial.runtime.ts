import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import {
  COOL_COLOR,
  HEAT_COLOR,
  tempText,
  type ClimateModel,
  type HvacTone,
} from '@/features/lovelace/domain/lovelace-home-climate.utils';
import {
  DIAL_CENTER,
  DIAL_RADIUS,
  DIAL_VIEWBOX,
  dialArcPath,
  dialShape,
  type DialHandle,
  type DialShape,
  type DialValues,
} from '@/features/lovelace/domain/lovelace-home-dial.utils';
import { animationOf, styleToSvg } from '@/features/lovelace/domain/lovelace-style.utils';

// The markup of the climate dial: SVG ring (ticks, track, filled arc, current marker, handles) and the centre (status, target, current temperature, or a heat and cool pair), and
// the live update used while dragging (the card does not repaint then, so the numbers and paths are set on the nodes directly).

export type DialView = {
  model: ClimateModel;
  values: DialValues;
  tone: HvacTone;
  /** the handle plus and minus move on a heat and cool range */ sel: 'low' | 'high';
  show: { current: boolean; steps: boolean };
};

const HANDLE_R = 13;
const TICK_R = 78;
const HANDLE_COLOR: Record<DialHandle, string | undefined> = {
  target: undefined,
  low: HEAT_COLOR,
  high: COOL_COLOR,
};
const ICON_MINUS =
  '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 12h14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
const ICON_PLUS =
  '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 12h14M12 5v14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';

/** class and style of an SVG shape: the element's line style, its animation. */
export function svgAt(
  ctx: CardContext,
  element: string,
  classes: string,
  base?: { stroke?: string },
): string {
  const s = ctx.style(element);
  const anim = animationOf(s);
  return `class="${[classes, anim.cls].filter(Boolean).join(' ')}" style="${esc([styleToSvg(s, base), anim.style].filter(Boolean).join(';'))}"`;
}

function ringMarkup(ctx: CardContext, v: DialView, shape: DialShape): string {
  const dual = v.model.dual;
  const track = `<path ${svgAt(ctx, 'dial', 'd-track')} d="${shape.track}"/>`;
  const ticks = `<path class="d-ticks" d="${dialArcPath(0, 1, TICK_R)}"/>`;
  const progress =
    shape.progress && ctx.visible('progress')
      ? `<path ${svgAt(ctx, 'progress', 'd-progress')} data-d="progress" d="${shape.progress}"/>`
      : '';
  const m = shape.marker;
  const marker =
    m && v.show.current && ctx.visible('marker')
      ? `<line ${svgAt(ctx, 'marker', 'd-marker')} x1="${DIAL_CENTER + DIAL_RADIUS - 13}" y1="${DIAL_CENTER}" x2="${DIAL_CENTER + DIAL_RADIUS + 13}" y2="${DIAL_CENTER}" transform="rotate(${m.angle.toFixed(2)} ${DIAL_CENTER} ${DIAL_CENTER})"/>`
      : '';
  const handles = ctx.visible('handle')
    ? shape.handles
        .map(
          (h) =>
            `<circle ${svgAt(ctx, 'handle', `d-handle${dual && h.which === v.sel ? ' sel' : ''}`, { stroke: HANDLE_COLOR[h.which] })} data-h="${h.which}" cx="${h.x}" cy="${h.y}" r="${HANDLE_R}"/>`,
        )
        .join('')
    : '';
  const gradient = `<defs><linearGradient id="dg" gradientUnits="userSpaceOnUse" x1="24" y1="0" x2="216" y2="0"><stop offset="0" stop-color="${HEAT_COLOR}"/><stop offset="1" stop-color="${COOL_COLOR}"/></linearGradient></defs>`;
  return `<svg class="dial-svg" viewBox="0 0 ${DIAL_VIEWBOX} ${DIAL_VIEWBOX}" aria-hidden="true">${gradient}${ticks}${track}${progress}${marker}${handles}</svg>`;
}

function centerMarkup(ctx: CardContext, v: DialView): string {
  const m = v.model;
  const status = ctx.visible('status')
    ? `<div ${ctx.at('status', 'd-status')}>${ctx.text('status', v.tone.label)}</div>`
    : '';
  const now =
    m.current !== null && v.show.current && ctx.visible('current')
      ? `<div ${ctx.at('current', 'd-now')}>${ctx.text('current', `Now ${tempText(m.current, m.step, true)}`)}</div>`
      : '';
  if (m.unavailable) return `<div class="dial-c">${status}</div>`;
  if (m.off)
    return `<div class="dial-c"><div ${ctx.at('target', 'd-target off')}>Off</div>${now}</div>`;
  if (m.dual) {
    const row = (which: 'low' | 'high', label: string, value: number | null, color: string) =>
      `<button type="button" class="dv${v.sel === which ? ' sel' : ''}" data-sel="${which}" style="--c:${color}" aria-pressed="${v.sel === which}"><span class="dv-l">${label}</span><span class="dv-v" data-v="${which}">${tempText(value, m.step)}</span></button>`;
    return `<div class="dial-c">${status}<div ${ctx.at('target', 'd-dual')}>${row('low', 'Heat', v.values.low, HEAT_COLOR)}${row('high', 'Cool', v.values.high, COOL_COLOR)}</div>${now}</div>`;
  }
  const shown = v.values.target ?? m.current;
  const custom = ctx.style('target').text;
  const target = custom
    ? ctx.text('target', '')
    : `<span data-v="target">${tempText(shown, m.step)}</span>`;
  return `<div class="dial-c">${status}<div ${ctx.at('target', 'd-target')}>${target}</div>${v.values.target === null ? '' : now}</div>`;
}

function stepButtons(ctx: CardContext, v: DialView): string {
  if (!v.show.steps || !ctx.visible('step')) return '';
  const off = v.model.adjustable ? '' : ' disabled';
  const btn = (dir: -1 | 1, label: string, icon: string) =>
    `<button type="button" ${ctx.at('step', 'd-step')} data-step="${dir}" aria-label="${label}"${off}>${icon}</button>`;
  return `<div class="dial-steps">${btn(-1, 'Lower the temperature', ICON_MINUS)}${btn(1, 'Raise the temperature', ICON_PLUS)}</div>`;
}

/** The whole dial: aura, ring, centre and step buttons, as one focusable slider. */
export function dialMarkup(ctx: CardContext, v: DialView, aura: boolean): string {
  const m = v.model;
  const shape = dialShape(
    m.adjustable || m.dual ? v.values : { ...v.values, target: null, low: null, high: null },
  );
  const tone = v.tone.color ?? 'var(--dc-accent)';
  const now = v.values.target ?? v.values.low;
  const slider = m.adjustable
    ? `role="slider" aria-label="Target temperature" aria-valuemin="${m.min}" aria-valuemax="${m.max}" aria-valuenow="${now ?? ''}" aria-valuetext="${esc(m.dual ? `${tempText(v.values.low, m.step)} to ${tempText(v.values.high, m.step)}` : tempText(v.values.target, m.step))}"`
    : 'role="img" aria-label="Thermostat"';
  const glow =
    aura && ctx.visible('aura')
      ? `<div ${ctx.at('aura', `aura${v.tone.active ? ' active' : ''}`)}></div>`
      : '';
  const ring = m.adjustable ? '<div class="dial-ring"></div>' : '';
  return `<div class="dial${m.dual ? ' dual' : ''}${m.adjustable ? ' live' : ''}" style="--tone:${tone}"><div class="dial-face" data-act="dial" tabindex="0" ${slider}${m.adjustable ? ' data-drag' : ''}>${glow}${ringMarkup(ctx, v, shape)}${ring}${centerMarkup(ctx, v)}</div>${stepButtons(ctx, v)}</div>`;
}

/** While dragging: set the handles, the filled arc and the numbers on the live nodes. */
export function paintDial(root: ParentNode, values: DialValues, step: number): void {
  const shape = dialShape(values);
  root.querySelector('[data-d="progress"]')?.setAttribute('d', shape.progress);
  for (const h of shape.handles) {
    const c = root.querySelector(`[data-h="${h.which}"]`);
    c?.setAttribute('cx', String(h.x));
    c?.setAttribute('cy', String(h.y));
    const value = h.which === 'low' ? values.low : h.which === 'high' ? values.high : values.target;
    const text = root.querySelector(`[data-v="${h.which}"]`);
    if (text) text.textContent = tempText(value, step);
  }
}
