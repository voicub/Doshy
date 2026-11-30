// The stylesheet of the sparkline card.
export const SPARKLINE_CSS = `
.sl { display: grid; grid-template-columns: repeat(var(--cols, 1), minmax(0, 1fr)); gap: 10px; align-content: start; height: 100%; flex: 1; }
.sl-tile { position: relative; display: flex; flex-direction: column; gap: 6px; padding: 12px; min-width: 0; overflow: hidden; border-radius: calc(var(--dc-radius) * .7); background: rgb(var(--ml-text-rgb) / .06); border: 1px solid rgb(var(--ml-text-rgb) / .1); }
.sl-head { display: flex; align-items: center; gap: 8px; min-width: 0; }
.sl-head .dc-icon { --dc-size: 18px; color: var(--sc); }
.sl-label { flex: 1; min-width: 0; font-size: .86em; opacity: .8; font-weight: 600; }
.sl-val { font-size: 1.6em; font-weight: 700; line-height: 1.05; display: flex; align-items: baseline; gap: 4px; }
.sl-unit { font-size: .5em; font-weight: 600; opacity: .72; }
.sl-graph { position: relative; height: var(--gh, 56px); margin: 0 -4px; }
.sl-tile.wall { padding: 10px; min-height: 84px; }
.sl-tile.wall .sl-graph { position: absolute; left: 0; right: 0; bottom: 0; height: 58%; margin: 0; opacity: .75; }
.sl-tile.wall .sl-head, .sl-tile.wall .sl-val { position: relative; z-index: 1; pointer-events: none; }
.sl-tile.wall .sl-val { font-size: 1.45em; }
.sl-tile .sl-graph svg { touch-action: pan-y; }
`;
