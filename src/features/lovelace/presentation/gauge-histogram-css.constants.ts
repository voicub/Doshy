// The stylesheet of the histogram card.
export const HISTOGRAM_CSS = `
.hg { display: flex; flex-direction: column; gap: 8px; height: 100%; flex: 1; min-height: 0; }
.hg-head { display: flex; align-items: center; gap: 8px; min-width: 0; }
.hg-title { flex: 1; min-width: 0; font-weight: 650; overflow-wrap: anywhere; }
.hg-chart { position: relative; flex: 1; min-height: var(--ch, 180px); }
.hg-svg { display: block; width: 100%; height: 100%; overflow: visible; }
.hg-bar { fill: var(--dc-c); }
.hg-bar:hover { filter: brightness(1.18); }
.hg-grid { stroke: var(--dc-c); stroke-width: 1; }
.hg-axis text { fill: var(--dc-c, currentColor); font-size: 11px; opacity: .6; }
.hg-axis line { stroke: var(--dc-c); }
.hg-ax { text-anchor: middle; }
.hg-ay { text-anchor: end; }
.hg-az { text-anchor: start; }
.hg-mark { stroke: var(--dc-c); stroke-width: 2; fill: none; }
.hg-dashed { stroke-dasharray: 5 3; }
.hg-line { stroke: var(--dc-c); fill: none; stroke-linecap: round; stroke-linejoin: round; }
.hg-ext { stroke: var(--dc-c); stroke-width: 1.4; fill: none; stroke-linecap: round; opacity: .8; }
.hg-val { fill: var(--dc-c, currentColor); font-size: 11px; opacity: .8; text-anchor: middle; }
.hg-legend { display: flex; flex-wrap: wrap; gap: 6px; }
.hg-chip { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: 999px; background: rgb(var(--ml-text-rgb) / .08); border: 1px solid rgb(var(--ml-text-rgb) / .12); font-size: .8em; white-space: nowrap; }
.hg-chip i { width: 10px; height: 3px; border-radius: 2px; background: var(--hc); }
.hg-chip b { font-weight: 500; opacity: .65; }
[data-dc-anim='1'] .hg-bar { transform-box: fill-box; transform-origin: 50% 100%; animation: hg-grow .7s cubic-bezier(.25, .8, .25, 1) both; animation-delay: calc(var(--i, 0) * 16ms); }
@keyframes hg-grow { from { transform: scaleY(0); } to { transform: scaleY(1); } }
`;
