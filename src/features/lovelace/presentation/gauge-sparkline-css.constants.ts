// The stylesheet of the sparkline card.
export const SPARKLINE_CSS = `
.sl { display: grid; grid-template-columns: repeat(var(--cols, 1), minmax(0, 1fr)); gap: 10px; align-content: start; height: 100%; flex: 1; }
.sl-tile { position: relative; container-type: inline-size; display: flex; flex-direction: column; gap: 6px; padding: 12px; min-width: 0; overflow: hidden; border-radius: calc(var(--dc-radius) * .7); background: rgb(var(--ml-text-rgb) / .06); border: 1px solid rgb(var(--ml-text-rgb) / .1); }
.sl-head { display: flex; align-items: flex-start; gap: 8px; min-width: 0; }
.sl-head .dc-icon { --dc-size: 18px; color: var(--sc); flex: none; }
.sl-head .sl-label { flex: 1; min-width: 0; font-size: .86em; line-height: 1.25; opacity: .8; font-weight: 600; white-space: normal; overflow: hidden; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow-wrap: anywhere; }
.sl-val { font-size: clamp(1.15em, 13cqi, 1.6em); font-weight: 700; line-height: 1.05; display: flex; align-items: baseline; flex-wrap: wrap; gap: 0 4px; min-width: 0; overflow-wrap: anywhere; }
.sl-unit { font-size: max(.5em, 11px); font-weight: 600; opacity: .72; }
.sl-graph { position: relative; height: var(--gh, 56px); margin: 0 -4px; }
.sl-tile.wall { padding: 10px; min-height: 96px; }
.sl-tile.wall .sl-graph { flex: 1 1 36px; height: auto; min-height: 32px; margin: 2px -10px -10px; }
.sl-tile.wall .sl-graph .sp-svg { position: absolute; inset: 0; }
.sl-tile.wall .sl-val { font-size: clamp(1.1em, 12cqi, 1.45em); }
.sl-tile .sl-graph svg { touch-action: pan-y; }
@container (max-width: 130px) { .sl-head .dc-icon { display: none; } }
`;
