// The stylesheet of doshy-floorplan. The plan is a "world" box (plan units scaled to pixels) that is moved and scaled by one transform; markers and labels are HTML on top of it,
// scaled back by `1 / var(--k)` so they keep their size while the plan zooms.

export const FLOORPLAN_CSS = `
.fp-title { font-weight: 650; padding: 0 2px; }
.fp-box { position: relative; margin: 0 auto; border-radius: calc(var(--dc-radius) * .6); overflow: hidden; background: rgb(var(--ml-text-rgb) / .04); border: 1px solid rgb(var(--ml-text-rgb) / .1); touch-action: pan-y; cursor: grab; user-select: none; }
.fp-box.zoomed { touch-action: none; }
.fp-box.dragging { cursor: grabbing; }
.fp-world { position: absolute; transform-origin: 0 0; --k: 1; }
[data-dc-anim='1'] .fp-box:not(.dragging) .fp-world { transition: transform .28s cubic-bezier(.3, .8, .3, 1); }
.fp-bg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: fill; opacity: .5; pointer-events: none; }
.fp-svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.fp-room { fill: var(--dc-c, var(--fp-tint)); stroke: var(--dc-c, rgb(var(--ml-text-rgb) / .45)); stroke-width: 1.5; fill-opacity: .22; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
[data-dc-anim='1'] .fp-room { transition: fill .6s, fill-opacity .6s; }
.fp-label { position: absolute; transform: translate(-50%, -50%) scale(calc(1 / var(--k))); pointer-events: none; text-align: center; font-size: max(.78em, 11px); font-weight: 650; white-space: nowrap; padding: 1px 7px; border-radius: 8px; background: rgb(var(--ml-bg1-rgb, 20 20 24) / .55); }
.fp-label small { display: block; font-weight: 600; opacity: .85; font-size: 1em; }
.fp-dev { --d-c: var(--dc-accent); position: absolute; transform: translate(-50%, -50%) scale(calc(1 / var(--k))); display: flex; align-items: center; justify-content: center; min-width: var(--fp-s, 32px); height: var(--fp-s, 32px); padding: 0 2px; border-radius: calc(var(--fp-s, 32px) / 2); background: rgb(var(--ml-bg1-rgb, 20 20 24) / .82); border: 1.5px solid rgb(var(--ml-text-rgb) / .28); color: rgb(var(--ml-text-rgb) / .8); cursor: pointer; box-shadow: 0 2px 8px rgb(0 0 0 / .3); }
.fp-dev .dc-icon { --dc-size: calc(var(--fp-s, 32px) * .56); color: inherit; }
.fp-dev.on { border-color: var(--d-c); color: var(--d-c); background: color-mix(in srgb, var(--d-c) 22%, rgb(var(--ml-bg1-rgb, 20 20 24) / .85)); box-shadow: 0 0 calc(var(--ml-glow, .4) * 28px) 2px color-mix(in srgb, var(--d-c) 70%, transparent); }
.fp-dev.warn { --d-c: #ffb020; }
.fp-dev.gone { opacity: .4; }
.fp-val { font-size: .8em; font-weight: 700; padding: 0 8px 0 4px; font-variant-numeric: tabular-nums; color: var(--dc-text); }
.fp-dev:has(.fp-val) .dc-icon { margin-left: 6px; }
.fp-dev:active { filter: brightness(1.15); }
[data-dc-anim='1'] .fp-dev { transition: background .3s, box-shadow .3s, border-color .3s; }
.fp-ctl { position: absolute; right: 8px; bottom: 8px; display: flex; flex-direction: column; gap: 4px; z-index: 3; }
.fp-ctl.row { flex-direction: row; }
.fp-ctl button { width: 30px; height: 30px; padding: 0; border-radius: 9px; border: 1px solid rgb(var(--ml-text-rgb) / .22); background: rgb(var(--ml-bg1-rgb, 20 20 24) / .8); color: var(--dc-text); font: inherit; font-size: 17px; line-height: 1; cursor: pointer; }
.fp-ctl button:hover { background: rgb(var(--ml-accent-rgb) / .3); }
`;
