// Stylesheet pieces of the energy statistics cards that both cards use: the header (unit switch, period row), chips, rings, state notes, legend and the shared energy colours.
// Everything animated sits under [data-dc-anim='1'] so Eco and reduced motion stay still.

export const ENERGY_COLORS = {
  solar: '#f5b83d',
  import: '#4ea3f2',
  export: '#b08cff',
  battery: '#3ddc97',
  consumption: 'var(--ml-accent)',
  home: 'var(--ml-accent)',
  other: '#8b97a8',
} as const;

export const STATS_CSS = `
.es { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.es-head { gap: 10px; flex-wrap: wrap; }
.es-head .dc-title { min-width: 40%; white-space: normal; overflow-wrap: anywhere; }
.es-seg { display: inline-flex; flex-wrap: wrap; max-width: 100%; padding: 3px; gap: 2px; border-radius: 18px; background: rgb(var(--ml-text-rgb) / .07); border: 1px solid rgb(var(--ml-text-rgb) / .1); flex: none; }
.es-seg-b { flex: 1 1 auto; min-width: 0; text-align: center; appearance: none; border: 0; background: transparent; color: inherit; font: inherit; font-size: .84em; font-weight: 600; opacity: .72; padding: 5px 12px; border-radius: 999px; cursor: pointer; transition: background .25s, color .25s, opacity .2s, box-shadow .25s; -webkit-tap-highlight-color: transparent; }
.es-seg-b:hover { opacity: 1; }
.es-seg-b.on { opacity: 1; background: var(--dc-accent); color: var(--ml-ink); box-shadow: 0 2px 10px -2px rgb(var(--ml-accent-rgb) / .55); }
.es-seg-b:focus-visible, .es-arrow:focus-visible, .es-bar-hit:focus-visible { outline: 2px solid var(--dc-accent); outline-offset: 2px; }
.es-nav > .es-chip { flex: 0 1 auto; min-width: 0; margin-left: auto; }
.es-nav { display: flex; align-items: center; gap: 6px; min-width: 0; flex-wrap: wrap; }
.es-arrow { width: 32px; height: 32px; padding: 0; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; flex: none; }
.es-arrow[disabled] { opacity: .3; pointer-events: none; }
.es-plabel { font-weight: 650; min-width: 4.5em; text-align: center; padding: 0 4px; }
.es-today, .es-back { padding: 4px 11px; font-size: .82em; border-radius: 999px; }
.es-chip { display: inline-flex; align-items: center; gap: 5px; padding: 4px 10px; border-radius: 14px; font-size: .82em; font-weight: 650; background: rgb(var(--ml-text-rgb) / .08); border: 1px solid rgb(var(--ml-text-rgb) / .12); max-width: 100%; }
.es-chip.good { color: #2fbf84; background: rgb(47 191 132 / .14); border-color: rgb(47 191 132 / .3); }
.es-chip.bad { color: #f0617a; background: rgb(240 97 122 / .13); border-color: rgb(240 97 122 / .3); }
.es-chip svg { width: 12px; height: 12px; }
.es-note { display: flex; align-items: center; justify-content: center; text-align: center; padding: 28px 16px; min-height: 120px; opacity: .78; border-radius: calc(var(--dc-radius) * .6); background: rgb(var(--ml-text-rgb) / .05); font-size: .92em; }
.es-skel { border-radius: calc(var(--dc-radius) * .5); background: rgb(var(--ml-text-rgb) / .07); min-height: 150px; }
[data-dc-anim='1'] .es-skel { animation: es-pulse 1.4s ease-in-out infinite; }
@keyframes es-pulse { 50% { opacity: .45; } }
.es-main, .es-body { transition: opacity .25s; }
.es.loading .es-main, .es.loading .es-body { opacity: .55; }
.es-ring { position: relative; display: flex; flex-direction: column; align-items: center; gap: 4px; min-width: 0; }
.es-ring svg { transform: rotate(-90deg); }
.es-ring-track { fill: none; stroke: rgb(var(--ml-text-rgb) / .12); }
.es-ring-arc { fill: none; stroke: var(--dc-c, var(--dc-accent)); stroke-linecap: round; }
[data-dc-anim='1'] .es-ring-arc { transition: stroke-dashoffset .9s cubic-bezier(.2,.8,.2,1); animation: es-ring-in .9s cubic-bezier(.2,.8,.2,1); }
@keyframes es-ring-in { from { stroke-dashoffset: var(--es-circ); } }
.es-ring-num { position: absolute; left: 0; right: 0; display: flex; align-items: center; justify-content: center; font-weight: 750; font-family: var(--ml-num-font, inherit); font-variant-numeric: var(--ml-num-variant, tabular-nums); }
.es-ring-num small { font-size: .62em; font-weight: 600; opacity: .7; margin-left: 1px; }
.es-ring-label { font-size: .82em; opacity: .78; text-align: center; line-height: 1.2; max-width: 9em; }
.es-legend { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: .84em; }
.es-leg { appearance: none; border: 0; background: transparent; color: inherit; font: inherit; display: inline-flex; align-items: center; gap: 6px; padding: 2px 4px; border-radius: 8px; cursor: pointer; opacity: .85; }
.es-leg:hover { opacity: 1; }
.es-leg.off { opacity: .4; text-decoration: line-through; }
.es-leg:focus-visible { outline: 2px solid var(--dc-accent); }
.es-dot { width: 10px; height: 10px; border-radius: 3px; flex: none; background: var(--dc-c); }
.es-unit { font-size: .72em; opacity: .7; margin-left: 3px; font-weight: 600; }
`;
