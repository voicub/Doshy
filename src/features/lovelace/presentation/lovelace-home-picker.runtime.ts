import {
  currentHs,
  currentKelvin,
  canColor,
  canTemp,
  kelvinRange,
  kelvinToSlider,
  paletteFor,
  pctOf,
  wheelThumb,
} from '@/features/lovelace/domain/lovelace-home-light.utils';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import { colorValue } from '@/features/lovelace/domain/lovelace-style.utils';
import { orbVars, type OrbModel } from '@/features/lovelace/presentation/lovelace-home-orb.runtime';

// The panel under the lights that opens from a light's tune button: brightness, colour temperature, a colour wheel and palette chips (only what that light can do).
// Controls are native range inputs (keyboard and screen reader friendly) and a pointer driven wheel; the wiring is LightControls.bindPicker.

export const WHEEL_SIZE = 132;
export const PICKER_CSS = `
.picker { display: flex; flex-direction: column; gap: 12px; padding: 14px; border-radius: calc(var(--dc-radius) * .8); background: rgb(var(--ml-text-rgb) / .06); border: 1px solid color-mix(in srgb, var(--orb-c) 35%, rgb(var(--ml-text-rgb) / .12)); }
.pk-head { display: flex; align-items: center; gap: 8px; font-weight: 650; }
.pk-head .grow { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pk-row { display: grid; grid-template-columns: 5.5em 1fr 3.2em; align-items: center; gap: 10px; font-size: .85em; }
.pk-row output { text-align: right; opacity: .75; font-variant-numeric: tabular-nums; }
.pk-range { -webkit-appearance: none; appearance: none; width: 100%; height: var(--pk-h, 8px); border-radius: 99px; background: rgb(var(--ml-text-rgb) / .16); outline-offset: 4px; margin: 0; cursor: pointer; touch-action: pan-y; }
.pk-range.kelvin { background: linear-gradient(90deg, #ff9d3a, #ffe2b8 45%, #ffffff 60%, #bcd8ff); }
.pk-range.bright { background: linear-gradient(90deg, rgb(var(--ml-text-rgb) / .16), var(--orb-c)); }
.pk-range::-webkit-slider-thumb { -webkit-appearance: none; width: 22px; height: 22px; border-radius: 50%; background: #fff; border: 3px solid var(--orb-c); box-shadow: 0 2px 8px rgb(0 0 0 / .35); }
.pk-range::-moz-range-thumb { width: 18px; height: 18px; border-radius: 50%; background: #fff; border: 3px solid var(--orb-c); box-shadow: 0 2px 8px rgb(0 0 0 / .35); }
.pk-color { display: flex; gap: 14px; align-items: center; flex-wrap: wrap; }
.wheel { position: relative; width: ${WHEEL_SIZE}px; height: ${WHEEL_SIZE}px; border-radius: 50%; flex: none; touch-action: none; cursor: crosshair;
  background: radial-gradient(circle closest-side, #fff, rgb(255 255 255 / 0)), conic-gradient(#f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00); box-shadow: inset 0 0 0 1px rgb(0 0 0 / .12), 0 4px 14px rgb(0 0 0 / .25); }
.wheel-thumb { position: absolute; left: 50%; top: 50%; width: 20px; height: 20px; margin: -10px 0 0 -10px; border-radius: 50%; border: 3px solid #fff; background: var(--orb-c); box-shadow: 0 1px 6px rgb(0 0 0 / .5); pointer-events: none; }
.swatches { display: flex; flex-wrap: wrap; gap: 8px; flex: 1; min-width: 140px; }
.sw { appearance: none; width: 28px; height: 28px; border-radius: 50%; border: 2px solid rgb(var(--ml-text-rgb) / .25); background: var(--c); padding: 0; cursor: pointer; transition: transform .15s; }
.sw:hover { transform: scale(1.12); }
.sw:focus-visible { outline: 2px solid var(--dc-accent); outline-offset: 2px; }
.tune { position: relative; z-index: 3; appearance: none; border: 0; background: transparent; color: rgb(var(--ml-text-rgb) / .7); width: 36px; height: 36px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; flex: none; transition: background .2s, color .2s; --dc-size: 20px; }
.tune:hover, .tune[aria-expanded='true'] { background: rgb(var(--ml-text-rgb) / .12); color: var(--orb-c); }
.tune:focus-visible { outline: 2px solid var(--dc-accent); }
.orbs .tune { position: absolute; top: -4px; right: -2px; width: 28px; height: 28px; --dc-size: 16px; background: rgb(var(--ml-bg1-rgb) / .7); }
`;

/** The warm to cool slider takes its track thickness from the `temp` element width and its thumb colour from its colour. */
function tempVars(ctx: CardContext, m: OrbModel): string {
  const t = ctx.style('temp', m.id);
  return [
    typeof t.width === 'number' ? `--pk-h:${Math.max(2, Math.min(24, t.width))}px` : '',
    t.color ? `--orb-c:${colorValue(t.color)}` : '',
  ]
    .filter(Boolean)
    .join(';');
}

/** The tune button of a light that can change colour or colour temperature. */
export function tuneButton(ctx: CardContext, m: OrbModel, open: boolean): string {
  if (!(canColor(m.st) || canTemp(m.st)) || !ctx.visible('tune', m.id)) return '';
  return `<button type="button" ${ctx.at('tune', 'tune', m.id)} data-tune="${esc(m.id)}" aria-expanded="${open}" aria-label="Colour and brightness of ${esc(m.name)}">${ctx.icon('tune', m.id, 'mdi:tune-variant')}</button>`;
}

/** The picker panel of one light. */
export function pickerHtml(ctx: CardContext, m: OrbModel): string {
  const id = esc(m.id);
  const st = m.st;
  const rows: string[] = [];
  if (m.dim) {
    const pct = pctOf(st) ?? (m.on ? 100 : 0);
    rows.push(
      `<label class="pk-row"><span>Brightness</span><input class="pk-range bright" type="range" min="1" max="100" step="1" value="${pct}" data-range="brightness" data-entity="${id}"><output>${pct}%</output></label>`,
    );
  }
  if (canTemp(st)) {
    const [lo, hi] = kelvinRange(st);
    const k = currentKelvin(st);
    const pos = Math.round(kelvinToSlider(k ?? (lo + hi) / 2, lo, hi) * 1000);
    rows.push(
      `<label class="pk-row"><span>Warm to cool</span><input ${ctx.at('temp', 'pk-range kelvin', m.id, tempVars(ctx, m))} type="range" min="0" max="1000" step="1" value="${pos}" data-range="kelvin" data-entity="${id}"><output>${k ?? ''}${k ? ' K' : ''}</output></label>`,
    );
  }
  const chips = paletteFor(st);
  const hs = currentHs(st);
  const thumb = hs ? wheelThumb(hs.h, hs.s, WHEEL_SIZE / 2) : { x: 0, y: 0 };
  const wheel =
    canColor(st) && ctx.visible('wheel', m.id)
      ? `<div ${ctx.at('wheel', 'wheel', m.id)} data-wheel data-entity="${id}" role="img" aria-label="Colour wheel"><span class="wheel-thumb" style="transform:translate(${thumb.x}px,${thumb.y}px)"></span></div>`
      : '';
  const swatches =
    chips.length && ctx.visible('swatch', m.id)
      ? `<div class="swatches" role="group" aria-label="Palette">${chips.map((c) => `<button type="button" ${ctx.at('swatch', 'sw', m.id, `--c:${c.css}`)} data-swatch="${esc(c.id)}" data-entity="${id}" aria-label="${esc(c.label)}" title="${esc(c.label)}"></button>`).join('')}</div>`
      : '';
  const color = wheel || swatches ? `<div class="pk-color">${wheel}${swatches}</div>` : '';
  return `<div ${ctx.at('picker', 'picker', m.id, orbVars(m))} data-key="picker"><div class="pk-head"><span class="grow">${esc(m.name)}</span><button type="button" class="dc-btn" data-tune="${id}" aria-label="Close the picker">Done</button></div>${rows.join('')}${color}</div>`;
}
