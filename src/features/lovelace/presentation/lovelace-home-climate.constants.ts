import { DIAL_CSS } from '@/features/lovelace/presentation/lovelace-home-dial.constants';

// The stylesheet of the climate card: its own layout, the heat and cool pair, the modes, chips and the humidity line, on top of the shared dial (lovelace-home-dial.constants.ts).

export const CLIMATE_CSS = `
.climate { display: flex; flex-direction: column; gap: var(--dc-gap); container-type: inline-size; min-height: 0; overflow-y: auto; padding-bottom: 8px; margin-bottom: -8px; scrollbar-width: none; }
.climate::-webkit-scrollbar { display: none; }
.cx { display: flex; flex-direction: column; gap: var(--dc-gap); min-width: 0; }
.cx:empty { display: none; }
.cl-grid { display: flex; flex-direction: column; gap: var(--dc-gap); }
@container (min-width: 520px) { .cl-grid { display: grid; grid-template-columns: minmax(0, var(--dial-max, 260px)) minmax(0, 1fr); column-gap: calc(var(--dc-gap) * 2); align-items: center; } .cl-grid .dial { width: 100%; } .cx .hum { justify-content: flex-start; } }
${DIAL_CSS}
.d-dual { display: flex; flex-direction: column; gap: 1.2cqw; pointer-events: auto; }
.dv { appearance: none; border: 0; background: transparent; color: inherit; font: inherit; display: flex; align-items: baseline; justify-content: center; gap: 2.4cqw; padding: .6cqw 3cqw; border-radius: 99px; cursor: pointer; transition: background .2s; }
.dv.sel { background: color-mix(in srgb, var(--c) 22%, transparent); }
.dv-l { font-size: max(11px, 4.6cqw); letter-spacing: .08em; text-transform: uppercase; color: var(--c); font-weight: 700; }
.dv-v { font-size: max(13px, 10cqw); font-weight: 700; font-variant-numeric: tabular-nums; line-height: 1.1; }
.dv:focus-visible { outline: 2px solid var(--dc-accent); }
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
