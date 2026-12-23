import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import type { Companion } from '@/features/lovelace/domain/lovelace-humidifier.utils';
import {
  comfortChip,
  percentText,
  type HumidityDialView,
} from '@/features/lovelace/presentation/humidifier-dial.runtime';

// The parts and the three flat variants of the humidifier card (compact, stat, tiles) as markup, and what the ring variant puts under the dial: the power button, the mode chips and the
// companion chips. The card wires the clicks (`data-hact`: power, mode, plug; `data-step`: plus and minus).

export type HumView = HumidityDialView & {
  companions: Companion[];
  show: { power: boolean; modes: boolean; chips: boolean };
  /** the trend graph of the stat variant, or '' */ trend: string;
  /** `data-act="card"` attributes when the config sets a card level action, else '' (a part of the card is only a button when it does something) */ cardAct: string;
};

const titleCase = (t: string): string =>
  t.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase());
const icon = (name: string): string =>
  `<span class="dc-icon"><ha-icon icon="${name}"></ha-icon></span>`;
const toneVar = (v: HumView): string => `--tone:${v.tone.color ?? 'var(--dc-accent)'}`;
const fallbackIcon = (v: HumView): string | undefined =>
  v.model.kind === 'switch' ? 'mdi:air-humidifier' : undefined;

export function headMarkup(ctx: CardContext, v: HumView): string {
  if (!ctx.visible('title')) return '';
  const title = ctx.text('title', ctx.name());
  const glyph = ctx.icon('title', undefined, fallbackIcon(v));
  return title || glyph
    ? `<div class="dc-head" ${v.cardAct}>${glyph}<div ${ctx.at('title', 'dc-title')}>${title}</div></div>`
    : '';
}

export function powerButton(ctx: CardContext, v: HumView): string {
  if (!v.show.power || !ctx.visible('power')) return '';
  const on = v.model.on;
  const dis = v.model.gone ? ' disabled' : '';
  return `<button type="button" ${ctx.at('power', 'hm-power')} data-hact="power" aria-pressed="${on}" aria-label="${on ? 'Turn off' : 'Turn on'}"${dis}>${icon('mdi:power')}<span>${on ? 'On' : 'Off'}</span></button>`;
}

export function modeChips(ctx: CardContext, v: HumView): string {
  const m = v.model;
  if (!v.show.modes || !m.modes.length || !ctx.visible('mode')) return '';
  const dis = m.on ? '' : ' disabled';
  const chips = m.modes
    .map(
      (mode) =>
        `<button type="button" ${ctx.at('mode', 'hm-chip')} data-hact="mode" data-mode="${esc(mode)}" aria-pressed="${mode === m.mode}"${dis}>${esc(titleCase(mode))}</button>`,
    )
    .join('');
  return `<div class="hm-chips" role="group" aria-label="Mode">${chips}</div>`;
}

/** The companions as chips. A plug chip is a switch you tap; the others open the details of their entity (an element action overrides). */
export function companionChips(ctx: CardContext, v: HumView): string {
  if (!v.show.chips || !v.companions.length || !ctx.visible('chip')) return '';
  const chips = v.companions
    .map((c) => {
      const body = `${icon(c.icon)}<span class="hm-l">${esc(c.label)}</span><b>${esc(c.value)}</b>`;
      const cls = `hm-chip hm-comp ${c.tone}`.trim();
      const name = `aria-label="${esc(`${c.label} ${c.value}`)}"`;
      return c.key === 'plug'
        ? `<button type="button" ${ctx.at('chip', cls, c.entity)} ${name} data-hact="plug" data-entity="${esc(c.entity)}" aria-pressed="${c.tone !== 'dim'}">${body}</button>`
        : `<span ${ctx.at('chip', cls, c.entity)} ${ctx.act('chip', c.entity)} ${name}>${body}</span>`;
    })
    .join('');
  return `<div class="hm-chips">${chips}</div>`;
}

/** What sits under the dial: the power button and the comfort word on one line, then the modes and the chips. */
export function ringExtras(ctx: CardContext, v: HumView): string {
  const row = `${powerButton(ctx, v)}${comfortChip(ctx, v)}`;
  return `${row ? `<div class="hm-actions">${row}</div>` : ''}${modeChips(ctx, v)}${companionChips(ctx, v)}`;
}

function stepButton(ctx: CardContext, dir: -1 | 1, enabled: boolean): string {
  if (!ctx.visible('step')) return '';
  const name = dir < 0 ? 'Lower' : 'Raise';
  return `<button type="button" ${ctx.at('step', 'hm-sbtn')} data-step="${dir}" aria-label="${name} the target humidity"${enabled ? '' : ' disabled'}><ha-icon icon="mdi:${dir < 0 ? 'minus' : 'plus'}"></ha-icon></button>`;
}

/** One row: icon, name and the readings, plus and minus, the power button. */
export function compactMarkup(ctx: CardContext, v: HumView): string {
  const m = v.model;
  const readings = [
    v.tone.label,
    m.current === null ? '' : `${percentText(m.current)} % now`,
    m.target === null || !m.on ? '' : `target ${percentText(v.target)} %`,
  ];
  const steps =
    v.showSteps && m.kind !== 'switch'
      ? `<div class="hm-steps">${stepButton(ctx, -1, m.adjustable)}${stepButton(ctx, 1, m.adjustable)}</div>`
      : '';
  return `<div class="hm-compact" style="${toneVar(v)}">${ctx.icon('title', undefined, fallbackIcon(v))}<div class="hm-ctext" ${v.cardAct}><div ${ctx.at('title', 'dc-title')}>${ctx.text('title', ctx.name())}</div><div ${ctx.at('status', 'hm-line')}>${ctx.text('status', readings.filter(Boolean).join(' \u00b7 '))}</div></div>${steps}${powerButton(ctx, v)}</div>`;
}

const scalePct = (value: number, min: number, max: number): number =>
  Math.round(Math.min(1, Math.max(0, (value - min) / (max - min))) * 1000) / 10;

/** The thin bar: the comfort band, the target tick and the reading dot on the humidity scale. */
function barMarkup(ctx: CardContext, v: HumView): string {
  const m = v.model;
  if (!ctx.visible('bar')) return '';
  const at = (x: number): number => scalePct(x, m.min, m.max);
  const band = v.band
    ? `<i class="hm-band" style="left:${at(v.band[0])}%;width:${(at(v.band[1]) - at(v.band[0])).toFixed(1)}%"></i>`
    : '';
  const goal = v.target ?? m.target;
  const tick = goal !== null && m.on ? `<i class="hm-tick" style="left:${at(goal)}%"></i>` : '';
  const dot = m.current === null ? '' : `<i class="hm-now" style="left:${at(m.current)}%"></i>`;
  const label = `Humidity ${percentText(m.current)} percent${m.target === null ? '' : `, target ${percentText(m.target)} percent`}`;
  return `<div ${ctx.at('bar', 'hm-bar')} role="img" aria-label="${esc(label)}">${band}${tick}${dot}</div>`;
}

/** A big reading with the comfort word, the status line, the bar, the trend and the chips. */
export function statMarkup(ctx: CardContext, v: HumView): string {
  const m = v.model;
  const reading = ctx.visible('current')
    ? `<div class="hm-big" ${v.cardAct}><span ${ctx.at('current', 'hm-num dc-value')}>${ctx.text('current', m.current === null ? '--' : percentText(m.current))}</span><small class="hm-pct">%</small>${comfortChip(ctx, v)}</div>`
    : '';
  const goal = m.target !== null && m.on ? ` \u00b7 target ${percentText(v.target)} %` : '';
  const sub = ctx.visible('status')
    ? `<div ${ctx.at('status', 'hm-line')}>${ctx.text('status', `${v.tone.label}${goal}`)}</div>`
    : '';
  const trend = v.trend ? `<div class="hm-trend">${v.trend}</div>` : '';
  return `<div class="hm-stat" style="${toneVar(v)}"><div class="hm-top">${headMarkup(ctx, v)}${powerButton(ctx, v)}</div>${reading}${sub}${barMarkup(ctx, v)}${trend}${modeChips(ctx, v)}${companionChips(ctx, v)}</div>`;
}

function tile(
  ctx: CardContext,
  label: string,
  value: string,
  o: { entity?: string; extra?: string; tone?: string; plain?: boolean } = {},
): string {
  const act = o.plain ? '' : ctx.act('tile', o.entity);
  return `<div ${ctx.at('tile', `hm-tile ${o.tone ?? ''}`.trim(), o.entity)} ${act}><span class="hm-l">${esc(label)}</span><b class="hm-v">${value}</b>${o.extra ?? ''}</div>`;
}

/** A grid of tiles: the reading, the target with plus and minus, the state with the power button, then one tile per companion. */
export function tilesMarkup(ctx: CardContext, v: HumView): string {
  const m = v.model;
  if (!ctx.visible('tile')) return '';
  const now = tile(ctx, 'Now', m.current === null ? '--' : `${esc(percentText(m.current))} %`, {
    extra: comfortChip(ctx, v),
  });
  const goal =
    m.kind === 'switch'
      ? ''
      : `<div ${ctx.at('tile', 'hm-tile hm-wide')}><span class="hm-l">Target</span><div class="hm-tgt">${stepButton(ctx, -1, m.adjustable)}<b class="hm-v" data-v="target">${m.target === null || !m.on ? '--' : `${esc(percentText(v.target))} %`}</b>${stepButton(ctx, 1, m.adjustable)}</div></div>`;
  // a plain tile: its power button is a control of its own, a tap on the tile must not also open the details
  const state = tile(ctx, 'State', esc(v.tone.label), { extra: powerButton(ctx, v), plain: true });
  const rest = v.show.chips
    ? v.companions
        .map((c) => tile(ctx, c.label, esc(c.value), { entity: c.entity, tone: c.tone }))
        .join('')
    : '';
  return `<div class="hm-tiles" style="${toneVar(v)}">${now}${goal}${state}${rest}</div>`;
}
