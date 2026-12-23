// The stylesheet of the energy sankey card (on top of the base sheet and energy-stats-styles.constants.ts). Draw-in and band morphing only at the full tier.

export const SANKEY_CSS = `
.sk-wrap { position: relative; min-width: 0; }
.sk-svg { width: 100%; height: auto; overflow: visible; touch-action: pan-y; }
.sk-link { fill: var(--dc-c); fill-opacity: .5; transition: opacity .25s, fill-opacity .25s; cursor: default; }
.sk-link:hover { fill-opacity: .78; }
.sk-link.dim, .sk-node.dim { opacity: .14; }
.sk-name.dim, .sk-value.dim { opacity: .25; }
.sk-node { fill: var(--dc-c); transition: opacity .25s; outline: none; touch-action: manipulation; }
.sk-node:focus-visible { stroke: var(--dc-text); stroke-width: 2; }
.sk-name, .sk-value { paint-order: stroke fill; stroke: rgb(var(--ml-bg1-rgb) / .72); stroke-width: 3px; stroke-linejoin: round; pointer-events: none; transition: opacity .25s; }
.sk-name { font-size: 11px; font-weight: 650; fill: var(--dc-c, var(--dc-text)); }
.sk-value { font-size: 11px; font-variant-numeric: tabular-nums; fill: var(--dc-c, rgb(var(--ml-text-rgb) / .7)); }
[data-dc-anim='1'] .sk-reveal { animation: sk-reveal 1.1s cubic-bezier(.3,.7,.2,1); }
@keyframes sk-reveal { from { width: 0; } }
[data-dc-anim='1'] .sk-node { animation: sk-pop .6s cubic-bezier(.2,.8,.2,1) both; transform-box: fill-box; transform-origin: center; }
@keyframes sk-pop { from { opacity: 0; transform: scaleY(.2); } }
.sk-foot { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px; font-size: .82em; }
.sk-foot .es-leg { cursor: default; }
.sk-live { display: inline-flex; align-items: center; gap: 6px; font-size: .82em; font-weight: 650; }
.sk-live i { width: 8px; height: 8px; border-radius: 50%; background: #3ddc97; box-shadow: 0 0 8px #3ddc97; }
[data-dc-anim='1'] .sk-live i { animation: es-pulse 1.6s ease-in-out infinite; }
`;
