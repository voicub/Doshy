// The stylesheet of the climate card. --tone is the colour of what the thermostat is doing (set on `.dial`); the aura breathes only at the full tier ([data-dc-anim='1']).
// A thumb drags the thermostat only by its ring: `.dial-ring` is a donut (clip-path) with touch-action none over a face that keeps `pan-y`, so the numbers and the +/- row scroll the page.

/** Inner edge of the draggable ring as a share of the dial radius; the ticks, track, handles and marker all lie outside it. */
export const DIAL_RING_INNER = 0.62;
const RING_POINTS = 48;

/** `polygon(evenodd, ...)` of a donut over the dial square: the outer circle forward, the inner circle back, in percent of the box. */
function donutClip(inner: number): string {
  const ring = (radius: number, reverse: boolean): string[] =>
    Array.from({ length: RING_POINTS + 1 }, (_, i) => {
      const a = ((reverse ? RING_POINTS - i : i) / RING_POINTS) * 2 * Math.PI;
      return `${(50 + radius * Math.cos(a)).toFixed(2)}% ${(50 + radius * Math.sin(a)).toFixed(2)}%`;
    });
  return `polygon(evenodd, ${[...ring(50, false), ...ring(50 * inner, true)].join(', ')})`;
}

export const CLIMATE_CSS = `
.climate { display: flex; flex-direction: column; gap: var(--dc-gap); container-type: inline-size; min-height: 0; overflow-y: auto; padding-bottom: 8px; margin-bottom: -8px; scrollbar-width: none; }
.climate::-webkit-scrollbar { display: none; }
.cx { display: flex; flex-direction: column; gap: var(--dc-gap); min-width: 0; }
.cx:empty { display: none; }
.cl-grid { display: flex; flex-direction: column; gap: var(--dc-gap); }
@container (min-width: 520px) { .cl-grid { display: grid; grid-template-columns: minmax(0, var(--dial-max, 260px)) minmax(0, 1fr); column-gap: calc(var(--dc-gap) * 2); align-items: center; } .cl-grid .dial { width: 100%; } .cx .hum { justify-content: flex-start; } }
.dial { position: relative; width: min(100%, var(--dial-max, 260px)); margin: 0 auto; container-type: inline-size; }
.dial-face { position: relative; aspect-ratio: 1; width: 100%; border-radius: 50%; outline-offset: -3px; }
.dial-face:focus-visible { outline: 2px solid var(--dc-accent); }
.dial-face[data-drag] { touch-action: pan-y; cursor: grab; }
.dial-face.dragging { cursor: grabbing; }
.dial-ring { position: absolute; inset: 0; z-index: 2; touch-action: none; clip-path: ${donutClip(DIAL_RING_INNER)}; }
.dial-svg { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 1; }
.d-handle, .dial-svg [class*="anim-"] { transform-box: fill-box; transform-origin: center; }
.d-track { fill: none; stroke: var(--dc-c, rgb(var(--ml-text-rgb) / .13)); stroke-width: 14; stroke-linecap: round; }
.d-ticks { fill: none; stroke: rgb(var(--ml-text-rgb) / .22); stroke-width: 6; stroke-dasharray: 1.2 4.4; }
@container (max-width: 170px) { .d-ticks { display: none; } }
.d-progress { fill: none; stroke: var(--dc-c, var(--tone)); stroke-width: 14; stroke-linecap: round; filter: drop-shadow(0 0 5px color-mix(in srgb, var(--tone) 70%, transparent)); transition: d .35s cubic-bezier(.2,.8,.2,1), stroke .4s; }
.dial.dual .d-progress { stroke: var(--dc-c, url(#dg)); filter: none; }
.d-marker { stroke: var(--dc-c, rgb(var(--ml-text-rgb) / .9)); stroke-width: 3; stroke-linecap: round; }
.d-handle { fill: #fff; stroke: var(--dc-c, var(--tone)); stroke-width: 4.5; filter: drop-shadow(0 2px 5px rgb(0 0 0 / .4)); transition: cx .35s cubic-bezier(.2,.8,.2,1), cy .35s cubic-bezier(.2,.8,.2,1); }
.d-handle.sel { stroke-width: 6.5; }
.dial-face.dragging .d-handle, .dial-face.dragging .d-progress { transition: none; }
.dial-face.dragging .d-handle { transform: scale(1.12); }
.dial:not(.live) .d-track { opacity: .7; }
.aura { position: absolute; inset: 6%; border-radius: 50%; z-index: 0; pointer-events: none; opacity: 0; transition: opacity .6s;
  background: radial-gradient(circle, color-mix(in srgb, var(--tone) 42%, transparent) 0%, color-mix(in srgb, var(--tone) 16%, transparent) 52%, transparent 72%); }
.aura.active { opacity: 1; }
[data-dc-anim='1'] .aura.active { animation: aura-breathe calc(4.2s * var(--dc-speed, 1)) ease-in-out infinite; }
@keyframes aura-breathe { 50% { transform: scale(1.08); opacity: .7; } }
.dial-c { position: absolute; inset: 20% 16% 30%; z-index: 2; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1cqw; text-align: center; pointer-events: none; }
.d-status { font-size: max(11px, 5.2cqw); letter-spacing: .12em; text-transform: uppercase; font-weight: 700; color: var(--tone); opacity: .95; }
.d-target { font-family: var(--ml-num-font, inherit); font-variant-numeric: tabular-nums; font-weight: 700; font-size: 20cqw; line-height: 1; letter-spacing: -.02em; }
.d-target.off { font-size: 14cqw; opacity: .6; }
.d-now { font-size: max(11px, 5.6cqw); opacity: .72; font-variant-numeric: tabular-nums; }
.d-dual { display: flex; flex-direction: column; gap: 1.2cqw; pointer-events: auto; }
.dv { appearance: none; border: 0; background: transparent; color: inherit; font: inherit; display: flex; align-items: baseline; justify-content: center; gap: 2.4cqw; padding: .6cqw 3cqw; border-radius: 99px; cursor: pointer; transition: background .2s; }
.dv.sel { background: color-mix(in srgb, var(--c) 22%, transparent); }
.dv-l { font-size: max(11px, 4.6cqw); letter-spacing: .08em; text-transform: uppercase; color: var(--c); font-weight: 700; }
.dv-v { font-size: max(13px, 10cqw); font-weight: 700; font-variant-numeric: tabular-nums; line-height: 1.1; }
.dv:focus-visible { outline: 2px solid var(--dc-accent); }
.dial-steps { position: absolute; left: 0; right: 0; bottom: 3%; z-index: 3; display: flex; justify-content: center; gap: 36cqw; pointer-events: none; }
.d-step { pointer-events: auto; appearance: none; width: 13cqw; height: 13cqw; min-width: 40px; min-height: 40px; border-radius: 50%; border: 1px solid rgb(var(--ml-text-rgb) / .2); background: rgb(var(--ml-text-rgb) / .09); color: inherit; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; transition: transform .12s, background .2s, border-color .2s; touch-action: manipulation; user-select: none; }
.d-step:hover:not(:disabled) { background: color-mix(in srgb, var(--tone) 28%, transparent); border-color: color-mix(in srgb, var(--tone) 60%, transparent); }
.d-step:active:not(:disabled) { transform: scale(.92); }
.d-step:disabled { opacity: .35; cursor: default; }
.d-step:focus-visible { outline: 2px solid var(--dc-accent); outline-offset: 2px; }
.modes { display: grid; grid-template-columns: repeat(auto-fit, minmax(64px, 1fr)); gap: 8px; }
.md { appearance: none; display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 8px 4px; font: inherit; font-size: .8em; color: inherit; border-radius: calc(var(--dc-radius) * .6); border: 1px solid rgb(var(--ml-text-rgb) / .14); background: rgb(var(--ml-text-rgb) / .06); cursor: pointer; transition: background .25s, border-color .25s, transform .12s; }
.md .dc-icon { --dc-size: 22px; color: rgb(var(--ml-text-rgb) / .75); }
.md:active { transform: scale(.96); }
.md[aria-pressed='true'] { background: color-mix(in srgb, var(--mc, var(--dc-accent)) 24%, transparent); border-color: color-mix(in srgb, var(--mc, var(--dc-accent)) 70%, transparent); }
.md[aria-pressed='true'] .dc-icon { color: var(--mc, var(--dc-accent)); }
.md:focus-visible, .pc:focus-visible { outline: 2px solid var(--dc-accent); outline-offset: -2px; }
.chiprow { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.chiprow .lbl { font-size: .8em; opacity: .65; margin-right: 2px; }
.pc { appearance: none; font: inherit; font-size: .85em; color: inherit; padding: 5px 12px; border-radius: 999px; border: 1px solid rgb(var(--ml-text-rgb) / .14); background: rgb(var(--ml-text-rgb) / .07); cursor: pointer; transition: background .25s, border-color .25s; }
.pc[aria-pressed='true'] { background: color-mix(in srgb, var(--dc-accent) 26%, transparent); border-color: color-mix(in srgb, var(--dc-accent) 65%, transparent); }
.hum { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; justify-content: center; font-size: .9em; }
.hum .dc-icon { --dc-size: 18px; color: var(--dc-accent2); }
.hum .hv { font-weight: 700; font-variant-numeric: tabular-nums; }
.hum .dc-label { font-size: .9em; }
.hum .hb { appearance: none; width: 30px; height: 30px; border-radius: 50%; border: 1px solid rgb(var(--ml-text-rgb) / .2); background: rgb(var(--ml-text-rgb) / .08); color: inherit; font: inherit; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
.hum .hb:focus-visible { outline: 2px solid var(--dc-accent); }
.hum .hb[aria-pressed='true'] { background: var(--dc-accent); color: var(--ml-ink); }
`;
