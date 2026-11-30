import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import {
  HVAC_COLORS,
  modeIcon,
  modeLabel,
  type ClimateModel,
  type Humidifier,
} from '@/features/lovelace/domain/lovelace-home-climate.utils';

// What sits under the dial: the mode buttons, preset and fan chips, the humidity line (with the humidifier's target and power). Markup only; the card wires the clicks.

export type Extras = { modes: boolean; presets: boolean; fan: boolean; humidity: boolean };

const pretty = (v: string): string => v.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase());

function chips(
  ctx: CardContext,
  element: 'preset' | 'fan',
  attr: string,
  label: string,
  list: readonly string[],
  active: string,
): string {
  if (!list.length || !ctx.visible(element)) return '';
  const buttons = list
    .map(
      (v) =>
        `<button type="button" ${ctx.at(element, 'pc')} ${attr}="${esc(v)}" aria-pressed="${v === active}">${esc(pretty(v))}</button>`,
    )
    .join('');
  return `<div class="chiprow" role="group" aria-label="${label}"><span class="lbl">${label}</span>${buttons}</div>`;
}

function humidity(
  ctx: CardContext,
  m: ClimateModel,
  h: Humidifier | undefined,
  shownTarget: number | null,
): string {
  if (!ctx.visible('humidity')) return '';
  const current = h?.current ?? m.humidity;
  if (current === null && !h) return '';
  const icon = '<span class="dc-icon"><ha-icon icon="mdi:water-percent"></ha-icon></span>';
  const now = current !== null ? `<span class="hv">${Math.round(current)}%</span>` : '';
  if (!h)
    return `<div ${ctx.at('humidity', 'hum')}>${icon}${now}<span class="dc-label">humidity</span></div>`;
  const dis = h.on ? '' : ' disabled';
  const target =
    h.on && shownTarget !== null
      ? `<button type="button" class="hb" data-hstep="-1" aria-label="Lower the target humidity"${dis}><ha-icon icon="mdi:minus"></ha-icon></button><span class="hv">${Math.round(shownTarget)}%</span><button type="button" class="hb" data-hstep="1" aria-label="Raise the target humidity"${dis}><ha-icon icon="mdi:plus"></ha-icon></button>`
      : '';
  return `<div ${ctx.at('humidity', 'hum')}>${icon}${now}<span class="dc-label">humidity</span>${target}<button type="button" class="hb" data-hpower aria-pressed="${h.on}" aria-label="Humidifier ${h.on ? 'on' : 'off'}"><ha-icon icon="mdi:power"></ha-icon></button></div>`;
}

export function extrasMarkup(
  ctx: CardContext,
  m: ClimateModel,
  show: Extras,
  h: Humidifier | undefined,
  humTarget: number | null,
): string {
  const modes =
    show.modes && m.modes.length && ctx.visible('mode')
      ? `<div class="modes" role="group" aria-label="Mode">${m.modes
          .map(
            (mode) =>
              `<button type="button" ${ctx.at('mode', 'md', undefined, `--mc:${HVAC_COLORS[mode] ?? 'var(--dc-accent)'}`)} data-mode="${esc(mode)}" aria-pressed="${mode === m.mode}"><span class="dc-icon"><ha-icon icon="${modeIcon(mode)}"></ha-icon></span><span>${esc(modeLabel(mode))}</span></button>`,
          )
          .join('')}</div>`
      : '';
  const presets = show.presets
    ? chips(ctx, 'preset', 'data-preset', 'Preset', m.presets, m.preset)
    : '';
  const fan = show.fan ? chips(ctx, 'fan', 'data-fan', 'Fan', m.fanModes, m.fan) : '';
  const hum = show.humidity ? humidity(ctx, m, h, humTarget) : '';
  return `${hum}${modes}${presets}${fan}`;
}
