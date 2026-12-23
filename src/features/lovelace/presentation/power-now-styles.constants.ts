// The stylesheet of doshy-power-now: the big number, the ring gauge, the sparkline, the cost and the flow chips. `--pn-c` is the colour of the current level.

export const POWER_NOW_CSS = `
.pn { container-type: inline-size; display: flex; flex-direction: column; gap: 8px; min-height: 0; flex: 1; }
.dc-head .dc-title { white-space: normal; overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.pn-top { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 8px 10px; }
.pn-main { display: flex; align-items: baseline; gap: 6px; flex-wrap: wrap; min-width: 0; }
.pn-num { font-family: var(--ml-num-font, inherit); font-variant-numeric: var(--ml-num-variant, tabular-nums); font-weight: 750; font-size: calc(var(--pn-size, 52px)); line-height: 1; letter-spacing: -.03em; color: var(--pn-c); transition: color .6s; }
.pn-unit { font-size: calc(var(--pn-size, 52px) * .36); font-weight: 650; opacity: .72; }
.pn-side { display: flex; flex-direction: column; align-items: flex-end; gap: 3px; font-size: .84em; text-align: right; flex: none; }
.pn-cost { opacity: .85; font-family: var(--ml-num-font, inherit); font-variant-numeric: var(--ml-num-variant, tabular-nums); }
.pn-max { opacity: .72; font-size: .94em; }
.pn-max b { font-weight: 700; opacity: 1; }
.pn-spark { position: relative; width: 100%; flex: 1; min-height: 56px; }
.pn-spark svg { width: 100%; height: 100%; overflow: visible; }
.pn-line { fill: none; stroke: var(--dc-c, var(--pn-c)); stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; transition: stroke .6s; }
.pn-area { stroke: none; }
.pn-dot { fill: var(--pn-c); }
.pn-halo { fill: var(--pn-c); opacity: .3; }
[data-dc-anim='1'] .pn-halo { animation: pn-ping 2.2s ease-out infinite; transform-box: fill-box; transform-origin: center; }
@keyframes pn-ping { 0% { transform: scale(.6); opacity: .5; } 100% { transform: scale(2.2); opacity: 0; } }
.pn-maxline { stroke: var(--dc-c, rgb(var(--ml-text-rgb) / .5)); stroke-width: 1; stroke-dasharray: 4 4; fill: none; }
.pn-maxtag { font-size: 12px; fill: var(--dc-text); opacity: .7; text-anchor: end; }
.pn-axis { display: flex; justify-content: space-between; font-size: max(.7em, 11px); opacity: .6; margin-top: 2px; }
.pn-ring-wrap { container-type: inline-size; position: relative; width: min(100%, 220px); margin: 0 auto; aspect-ratio: 1; flex: none; }
.pn-ring-wrap svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.pn-ring-track { fill: none; stroke: rgb(var(--ml-text-rgb) / .13); stroke-width: 7; stroke-linecap: round; }
.pn-ring-fg { fill: none; stroke: var(--dc-c, var(--pn-c)); stroke-width: 7; stroke-linecap: round; transition: stroke-dasharray .9s ease, stroke .6s; filter: drop-shadow(0 0 calc(var(--ml-glow, .4) * 6px) var(--pn-c)); }
.pn-ring-max { stroke: rgb(var(--ml-text-rgb) / .6); stroke-width: 2.4; stroke-linecap: round; }
.pn-ring-center { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; text-align: center; }
.pn-ring-center .pn-num { --pn-size: clamp(24px, 17cqi, 40px); }
.pn-ring-center > * { max-width: 66%; overflow-wrap: anywhere; }
.pn-chips { display: flex; flex-wrap: wrap; gap: 6px 8px; }
.pn-chip { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px 4px 7px; border-radius: 999px; background: color-mix(in srgb, var(--c) 12%, rgb(var(--ml-text-rgb) / .05)); border: 1px solid color-mix(in srgb, var(--c) 45%, transparent); font-size: .82em; white-space: nowrap; }
.pn-chip .dc-icon { --dc-size: 16px; color: var(--c); }
.pn-chip b { font-family: var(--ml-num-font, inherit); font-variant-numeric: var(--ml-num-variant, tabular-nums); font-weight: 750; }
.pn-chip small { font-size: 1em; opacity: .7; }
.pn-empty { text-align: center; opacity: .75; padding: 18px 8px; }
@container (max-width: 180px) { .pn-chip .dc-icon { display: none; } .pn-chip { padding-left: 10px; } }
`;
