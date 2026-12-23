// The stylesheet of doshy-heatmap (added to the base sheet of the card). Animation only at the full tier: `[data-dc-anim='1']`.

export const HEATMAP_CSS = `
.dc-head .dc-title { white-space: normal; overflow-wrap: anywhere; }
.hm-wrap { display: flex; flex-direction: column; gap: 10px; min-width: 0; min-height: 0; flex: 1; overflow-y: auto; overscroll-behavior-x: contain; }
.hm-wrap > :first-child { margin-top: auto; }
.hm-wrap > :last-child { margin-bottom: auto; }
.hm-scroll { display: flex; justify-content: center; overflow-x: auto; overflow-y: hidden; overscroll-behavior-x: contain; scrollbar-width: thin; padding: 2px 0; flex: none; }
.hm-scroll.over { justify-content: flex-start; }
.hm-svg { flex: none; max-width: none; overflow: visible; color: var(--dc-text); }
.hm-c { fill: var(--dc-accent); cursor: default; transition: opacity .2s; }
.hm-c.hm-e { fill: rgb(var(--ml-text-rgb) / .07); }
.hm-c:hover { opacity: .78; }
.hm-c.sel { stroke: var(--dc-text); stroke-width: 1.5; }
.hm-l { font-family: var(--ml-num-font, inherit); dominant-baseline: central; }
.hm-lx { dominant-baseline: auto; }
.hm-l { fill: var(--dc-c, rgb(var(--ml-text-rgb) / .62)); }
.hm-today { fill: none; stroke: var(--dc-c, var(--dc-text)); stroke-width: 1.5; pointer-events: none; }
.hm-detail { flex: none; font-size: .86em; text-align: center; min-height: 1.4em; color: rgb(var(--ml-text-rgb) / .78); font-variant-numeric: tabular-nums; }
.hm-detail b { color: var(--dc-text); font-weight: 650; }
.hm-legend { flex: none; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 4px 8px; font-size: max(11px, .78em); color: rgb(var(--ml-text-rgb) / .7); font-variant-numeric: tabular-nums; }
.hm-legend > span { white-space: nowrap; }
.hm-lg-bar { position: relative; width: min(220px, 52%); height: 8px; border-radius: 4px; flex: none; }
.hm-lg-mid { position: absolute; top: -2px; bottom: -2px; width: 2px; margin-left: -1px; background: rgb(var(--ml-text-rgb) / .55); border-radius: 1px; }
.hm-lg-swatches { display: flex; gap: 4px; align-items: flex-start; flex-wrap: wrap; justify-content: center; }
.hm-lg-sw { display: inline-flex; flex-direction: column; align-items: center; gap: 2px; }
.hm-lg-sw b { width: 14px; height: 10px; border-radius: 3px; background: var(--sw); }
.hm-lg-sw em { font-style: normal; font-size: 1em; }
.hm-note { text-align: center; font-size: .86em; opacity: .7; }
[data-dc-anim='1'] .hm-c { transform-box: fill-box; transform-origin: center; animation: hm-in .55s cubic-bezier(.2,.8,.2,1) backwards; animation-delay: calc(var(--i, 0) * 11ms); transition: fill .45s, opacity .2s; }
[data-dc-anim='1'] .hm-c.hm-e.ld { animation: hm-in .55s cubic-bezier(.2,.8,.2,1) backwards, hm-load 1.6s ease-in-out infinite; animation-delay: calc(var(--i, 0) * 11ms), calc(var(--i, 0) * 40ms); }
[data-dc-anim='1'] .hm-today { animation: hm-ring 2.4s ease-in-out infinite; }
@keyframes hm-in { from { opacity: 0; transform: scale(.35); } to { opacity: 1; transform: scale(1); } }
@keyframes hm-load { 50% { opacity: .45; } }
@keyframes hm-ring { 50% { opacity: .45; } }
`;
