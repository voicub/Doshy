// CSS of the pie card. Animation (draw-in sweep, smooth slice changes, explode) only at the full tier: Eco and reduced motion draw still.

export const PIE_CSS = `
.pie-body { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; min-width: 0; }
.pie-body.side { flex-direction: row; gap: 28px; }
.pie-wrap { position: relative; max-width: 100%; flex: none; }
.pie-svg { width: 100%; height: 100%; }
.pie-slice { fill: var(--dc-c); stroke: var(--dc-c); stroke-linejoin: round; cursor: pointer; outline: none; -webkit-tap-highlight-color: transparent; }
.pie-slice:focus-visible { stroke: var(--ml-text); stroke-width: 2; }
.pie-slice.dim { opacity: .5; }
.pie-track { fill: rgb(var(--ml-text-rgb) / .07); stroke: none; }
.pie-guide { fill: none; stroke: rgb(var(--ml-text-rgb) / .12); stroke-width: 1; stroke-dasharray: 2 4; }
/* --pie-k: user units per screen px, so a label is never drawn smaller than 11 px on a narrow card */
.pie-label { font-size: max(11px, calc(11px * var(--pie-k, 1))); font-weight: 650; fill: var(--dc-c, currentColor); pointer-events: none; font-variant-numeric: tabular-nums; }
.pie-label.inside { fill: var(--ml-ink, #fff); paint-order: stroke; stroke: rgb(0 0 0 / .18); stroke-width: 2px; }
.pie-leader { stroke: var(--dc-c, currentColor); stroke-width: 1; opacity: .4; fill: none; }
.pie-sweep { stroke-dasharray: 1 1; stroke-dashoffset: 0; }
.pie-center { position: absolute; display: flex; flex-direction: column; align-items: center; text-align: center; pointer-events: none; line-height: 1.15; width: 100%; }
.pie-center.chip { padding: 8px 12px; border-radius: 14px; background: rgb(var(--ml-bg1-rgb) / .82); border: 1px solid rgb(var(--ml-text-rgb) / .16); width: auto; }
.pie-cv { font-size: 1em; font-weight: 750; white-space: nowrap; letter-spacing: -.02em; }
.pie-cu { font-size: max(11px, .5em); font-weight: 600; opacity: .7; margin-left: .25em; letter-spacing: 0; }
.pie-cl { font-size: max(11px, .38em); opacity: .72; max-width: 100%; margin-top: 2px; }
.pie-cd { font-size: max(10px, .32em); opacity: .65; margin-top: 1px; white-space: normal; }
[data-dc-anim='1'] .pie-slice { transition: d .7s cubic-bezier(.2,.8,.2,1), transform .38s cubic-bezier(.3,1.4,.5,1), opacity .3s, filter .25s; filter: drop-shadow(0 0 calc(var(--ml-glow, 0) * 7px) color-mix(in srgb, var(--dc-c) 65%, transparent)); }
[data-dc-anim='1'] .pie-slice:hover { filter: brightness(1.14) drop-shadow(0 0 calc(var(--ml-glow, 0) * 9px) var(--dc-c)); }
[data-dc-anim='1'] .pie-sweep { animation: pie-sweep 1.05s cubic-bezier(.3,.7,.2,1) backwards; }
[data-dc-anim='1'] .pie-wrap.half .pie-sweep { animation-duration: .6s; }
[data-dc-anim='1'] .pie-label, [data-dc-anim='1'] .pie-leader { animation: pie-fade .6s .7s ease-out backwards; }
[data-dc-anim='1'] .pie-center { transition: opacity .3s; }
@keyframes pie-sweep { from { stroke-dashoffset: 1; } }
@keyframes pie-fade { from { opacity: 0; } }
`;
