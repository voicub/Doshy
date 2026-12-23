// The stylesheet of doshy-chart (on top of the base sheet). Colours come from the Look's `--ml-*` variables, an element's own colour arrives as `--dc-c`. Draw-in animations run
// only under `[data-dc-anim='1']`, which is the full tier: Eco and reduced motion draw the chart still.

export const CHART_CSS = `
.ch-head { flex: none; flex-wrap: wrap; row-gap: 6px; }
.ch-head .dc-title { flex: 1 0 auto; min-width: 0; max-width: 100%; white-space: normal; overflow-wrap: anywhere; }
.ch-periods { display: flex; flex-wrap: wrap; gap: 4px; margin-left: auto; justify-content: flex-end; }
.ch-chip { appearance: none; font: inherit; font-size: max(11px, .76em); color: inherit; padding: 3px 8px; cursor: pointer; transition: background .2s, color .2s, transform .12s; -webkit-tap-highlight-color: transparent; }
.ch-chip:hover { background: rgb(var(--ml-accent-rgb) / .2); }
.ch-chip:active { transform: scale(.95); }
.ch-chip.on { background: var(--dc-accent); color: var(--ml-ink); border-color: transparent; font-weight: 650; }
.ch-chip:focus-visible { outline: 2px solid var(--dc-accent); outline-offset: 2px; }
.ch-plot { position: relative; flex: 1 10 var(--ch-min, 180px); min-height: 80px; touch-action: pan-y; user-select: none; -webkit-user-select: none; cursor: crosshair; outline: none; border-radius: 8px; }
.ch-plot:focus-visible { outline: 2px solid var(--dc-accent); outline-offset: 3px; }
.ch-plot.stale .ch-svg { opacity: .4; }
.ch-svg { transition: opacity .25s; }
.ch-svg, .ch-ovl { position: absolute; inset: 0; width: 100%; height: 100%; }
.ch-ovl { pointer-events: none; z-index: 2; }
.ch-xh { position: absolute; inset: 0; overflow: visible; }
.ch-state { display: flex; align-items: center; justify-content: center; text-align: center; padding: 16px; opacity: .7; font-size: .92em; }
.ch-grid { fill: none; stroke: var(--dc-c, rgb(var(--ml-text-rgb) / .1)); stroke-width: 1; }
.ch-axis { fill: none; stroke: var(--dc-c, rgb(var(--ml-text-rgb) / .22)); stroke-width: 1; }
.ch-t { fill: var(--dc-c, rgb(var(--ml-text-rgb) / .64)); font-size: 11px; font-variant-numeric: tabular-nums; }
.ch-val { font-weight: 650; }
.ch-th-label, .ch-an-label { font-weight: 600; }
.ch-th-label, .ch-an-label, .ch-val { paint-order: stroke; stroke: rgb(var(--ml-bg1-rgb) / .8); stroke-width: 3px; stroke-linejoin: round; }
.ch-line { fill: none; stroke: var(--dc-c); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.ch-prev { fill: none; stroke: var(--dc-c); stroke-width: 1.5; stroke-dasharray: 5 4; opacity: .45; stroke-linecap: round; }
.ch-prev-bar { fill: none; stroke: var(--dc-c); stroke-width: 1; stroke-dasharray: 3 3; opacity: .55; }
.ch-th, .ch-an { fill: none; stroke: var(--dc-c, var(--ml-accent2)); }
.ch-dots, .ch-marker { fill: none; stroke: var(--dc-c); stroke-linecap: round; }
.ch-halo { transform-box: fill-box; transform-origin: center; }
.ch-cross { fill: none; stroke: var(--dc-c, rgb(var(--ml-text-rgb) / .5)); stroke-width: 1; }
.ch-col { fill: rgb(var(--ml-text-rgb) / .09); }
.ch-sel { fill: rgb(var(--ml-accent-rgb) / .18); stroke: var(--dc-accent); stroke-width: 1; }
.ch-tip { position: absolute; z-index: 5; pointer-events: none; padding: 7px 10px; border-radius: 10px; font-size: .82em; line-height: 1.4; background: rgb(var(--ml-bg1-rgb) / .94); color: var(--dc-text); border: 1px solid rgb(var(--ml-text-rgb) / .2); box-shadow: 0 8px 24px rgb(0 0 0 / .35); min-width: 110px; }
.ch-tip[hidden] { display: none; }
.ch-tip-time { font-weight: 700; margin-bottom: 3px; opacity: .85; }
.ch-tip-row { display: flex; align-items: center; gap: 6px; white-space: nowrap; }
.ch-tip-row i { width: 8px; height: 8px; border-radius: 50%; flex: none; }
.ch-tip-row b { margin-left: auto; padding-left: 14px; font-variant-numeric: tabular-nums; }
.ch-foot { display: flex; flex-direction: column; gap: var(--dc-gap); flex: 0 1 auto; min-height: 32px; overflow-y: auto; overscroll-behavior-x: contain; padding-bottom: 11px; margin-bottom: -11px; }
.ch-legend { display: flex; flex-wrap: wrap; gap: 4px 6px; flex: none; }
.ch-lg { appearance: none; background: transparent; border: 0; color: inherit; font: inherit; font-size: .82em; display: inline-flex; flex-wrap: wrap; align-items: center; gap: 0 6px; padding: 3px 9px; border-radius: 14px; text-align: left; cursor: pointer; transition: background .2s, opacity .2s; max-width: 100%; }
.ch-lg:hover { background: rgb(var(--ml-text-rgb) / .08); }
.ch-lg:focus-visible { outline: 2px solid var(--dc-accent); outline-offset: 1px; }
.ch-lg.off { opacity: .42; }
.ch-lg.off .ch-lg-name { text-decoration: line-through; }
.ch-sw { width: 14px; height: 4px; border-radius: 2px; flex: none; }
.ch-sw.bar { width: 9px; height: 9px; border-radius: 3px; }
.ch-lg-name { max-width: 100%; overflow-wrap: break-word; }
.ch-lg-val { opacity: .7; font-variant-numeric: tabular-nums; white-space: nowrap; flex: none; }
.ch-notes { font-size: .78em; opacity: .75; display: flex; flex-direction: column; gap: 2px; }
[data-dc-anim='1'] .ch-draw { stroke-dasharray: 1; stroke-dashoffset: 1; animation: ch-draw 1.1s cubic-bezier(.3, .7, .2, 1) forwards; }
[data-dc-anim='1'] .ch-fade { animation: ch-fade .9s ease-out .25s both; }
[data-dc-anim='1'] .ch-grow { animation: ch-grow .75s cubic-bezier(.2, .8, .2, 1) both; }
[data-dc-anim='1'] .ch-state.busy { animation: ch-breathe 1.6s ease-in-out infinite; }
@keyframes ch-draw { to { stroke-dashoffset: 0; } }
@keyframes ch-fade { from { opacity: 0; } }
@keyframes ch-grow { from { transform: scaleY(0); } }
@keyframes ch-breathe { 50% { opacity: .35; } }
`;
