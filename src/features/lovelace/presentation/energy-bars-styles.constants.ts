// The stylesheet of the energy bars card (on top of the base sheet and energy-stats-styles.constants.ts).

export const BARS_CSS = `
.es-main { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
.es.wide .es-main { flex-direction: row; align-items: stretch; gap: 16px; }
.es-chartcol { display: flex; flex-direction: column; gap: 8px; min-width: 0; flex: 1; }
.es-side { display: flex; flex-direction: column; justify-content: center; gap: 14px; flex: none; }
.es.wide .es-side { width: 196px; }
.es-rings { display: flex; justify-content: space-around; align-items: flex-start; gap: 8px; }
.es-chart { width: 100%; height: auto; overflow: visible; touch-action: pan-y; }
.es-grid { stroke: var(--dc-c, rgb(var(--ml-text-rgb) / .1)); stroke-width: 1; }
.es-zero { stroke: var(--dc-c, rgb(var(--ml-text-rgb) / .3)); }
.es-ay, .es-ax { fill: var(--dc-c, rgb(var(--ml-text-rgb) / .64)); font-size: 11px; font-variant-numeric: tabular-nums; }
.es-au { font-weight: 650; opacity: .85; }
.es-ax.future { opacity: .45; }
.es-now { fill: rgb(var(--ml-accent-rgb) / .08); }
.es-seg { fill: var(--dc-c); fill-opacity: .94; transition: opacity .2s; }
[data-dc-anim='1'] .es-seg:not([class*='anim-']) { transform-box: fill-box; transform-origin: 50% 100%; animation: es-grow .7s cubic-bezier(.2,.8,.2,1) both; animation-delay: calc(var(--i, 0) * 18ms); }
[data-dc-anim='1'] .es-seg.neg:not([class*='anim-']) { transform-origin: 50% 0; }
@keyframes es-grow { from { transform: scaleY(0); opacity: 0; } }
.es-bar-hit { fill: transparent; outline: none; transition: fill .15s; }
.es-bar-hit.zoom { cursor: zoom-in; }
.es-bar-hit:hover, .es-bar-hit:focus-visible { fill: rgb(var(--ml-text-rgb) / .07); }
.es-tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(98px, 1fr)); gap: 8px; }
.es-tile { padding: 8px 11px; }
.es-tile-l { display: flex; align-items: center; gap: 6px; min-width: 0; }
.es-tile-l .dc-label { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.es-tile-v { font-size: 1.15em; margin-top: 2px; white-space: nowrap; }
.es-tile-ic { color: var(--dc-accent2); }
.es-empty-chart { min-height: 150px; }
`;
