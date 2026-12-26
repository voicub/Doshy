// CSS of the radar card. The draw-in (series grow from the centre) and smooth changes only at the full tier.

export const RADAR_CSS = `
.rd-wrap { width: 100%; margin: 0 auto; }
.rd-svg { width: 100%; height: auto; }
.rd-ring { fill: none; stroke: rgb(var(--ml-text-rgb) / .16); stroke-width: 1; }
.rd-ring.outer { stroke: rgb(var(--ml-text-rgb) / .28); }
.rd-axis { stroke: rgb(var(--ml-text-rgb) / .16); stroke-width: 1; }
.rd-area { fill: var(--dc-c); fill-opacity: .2; stroke: none; }
.rd-line { fill: none; stroke: var(--dc-c); stroke-width: 2; stroke-linejoin: round; }
.rd-marker { fill: var(--dc-c); stroke: rgb(var(--ml-bg1-rgb) / .9); stroke-width: 1.5; }
.rd-hit { stroke: transparent; stroke-width: 28; stroke-linecap: round; fill: none; pointer-events: stroke; }
.rd-hit:hover + .rd-hit-mark, .rd-hit:hover { stroke: rgb(var(--ml-text-rgb) / .06); }
/* --rd-k: user units per screen px, so a label is never drawn smaller than 11 px on a narrow card */
.rd-label { font-size: max(12px, calc(11px * var(--rd-k, 1))); font-weight: 600; fill: var(--dc-c, currentColor); }
.rd-label tspan.v { font-weight: 750; opacity: .75; }
.rd-ringlabel { font-size: max(9px, calc(11px * var(--rd-k, 1))); opacity: .65; fill: var(--dc-c, currentColor); font-variant-numeric: tabular-nums; }
.rd-axes { display: flex; flex-wrap: wrap; justify-content: center; gap: 2px 14px; margin: 0; padding: 0; list-style: none; font-size: max(11px, .82em); }
.rd-axes b { font-weight: 750; opacity: .75; margin-right: 2px; }
.rd-axes .v { font-weight: 700; opacity: .75; }
.rd-body { display: flex; flex-direction: column; align-items: center; gap: 10px; }
.rd-body.side { flex-direction: row; gap: 24px; }
[data-dc-anim='1'] .rd-series { transform-origin: 200px 180px; animation: rd-pop .85s cubic-bezier(.2,.9,.3,1) backwards; }
[data-dc-anim='1'] .rd-area, [data-dc-anim='1'] .rd-line { transition: d .6s cubic-bezier(.2,.8,.2,1), fill-opacity .3s; }
[data-dc-anim='1'] .rd-marker { transition: cx .6s cubic-bezier(.2,.8,.2,1), cy .6s cubic-bezier(.2,.8,.2,1); }
[data-dc-anim='1'] .rd-label { animation: rd-fade .5s .45s ease-out backwards; }
@keyframes rd-pop { from { transform: scale(.05); opacity: 0; } }
@keyframes rd-fade { from { opacity: 0; } }
`;
