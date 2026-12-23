// The stylesheet of doshy-timeline (added to the base sheet of the card). Animation only at the full tier: `[data-dc-anim='1']`.

export const TIMELINE_CSS = `
.tl { display: flex; flex-direction: column; gap: 10px; min-width: 0; min-height: 0; flex: 1; overflow-y: auto; overscroll-behavior-x: contain; --ox: 0px; }
.tl-rows { margin-top: auto; }
.tl-lgw { margin-bottom: auto; }
.tl.left { --ox: calc(var(--lw) + 10px); }
.tl-head { flex-wrap: wrap; row-gap: 6px; }
.tl-heading { flex: 1 1 4.5em; }
.tl-head .dc-title { white-space: normal; overflow-wrap: anywhere; }
.tl-defs { position: absolute; width: 0; height: 0; overflow: hidden; }
.tl-rows { position: relative; display: flex; flex-direction: column; gap: var(--gap); }
.tl-ov { position: absolute; top: 0; bottom: 0; left: var(--ox); width: calc(100% - var(--ox)); height: 100%; pointer-events: none; overflow: visible; z-index: 0; }
.tl-lane { position: relative; z-index: 1; display: flex; flex-direction: column; gap: 5px; min-width: 0; touch-action: pan-y; }
.tl-lane[data-act] { touch-action: pan-y; }
.tl.pan .tl-lane { cursor: grab; }
.tl.pan .tl-lane:active { cursor: grabbing; }
.tl.left .tl-lane { flex-direction: row; align-items: center; gap: 10px; }
.tl-label { display: flex; align-items: center; gap: 7px; min-width: 0; font-size: .9em; font-weight: 600; }
.tl.left .tl-label { width: var(--lw); flex: none; }
.tl-label .dc-icon { --dc-size: 18px; color: rgb(var(--ml-text-rgb) / .78); }
.tl-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
.tl-cur { margin-left: auto; padding-left: 6px; font-weight: 500; font-size: .92em; opacity: .7; white-space: nowrap; flex: none; }
.tl.left .tl-cur { display: none; }
.tl-track { position: relative; flex: 1; min-width: 0; overflow: hidden; background: rgb(var(--ml-text-rgb) / .07); }
.tl-ts { display: block; width: 100%; overflow: hidden; }
.tl-s { transition: opacity .2s; }
.tl-s:hover { opacity: .82; }
.tl-hbg { fill: rgb(var(--ml-text-rgb) / .05); }
.tl-hl { stroke: rgb(var(--ml-text-rgb) / .3); }
.tl-g { stroke: var(--dc-c, rgb(var(--ml-text-rgb) / .1)); stroke-width: 1; }
.tl-now { stroke: var(--dc-c, var(--dc-accent2)); stroke-width: 1.5; fill: var(--dc-c, var(--dc-accent2)); }
.tl-now circle { stroke: none; }
.tl-axisrow { margin-left: var(--ox); height: 16px; margin-top: -4px; }
.tl-axis-svg { width: 100%; height: 16px; overflow: visible; }
.tl-t { font-size: 11px; fill: var(--dc-c, rgb(var(--ml-text-rgb) / .62)); font-family: var(--ml-num-font, inherit); }
.tl-legend { display: flex; flex-wrap: wrap; gap: 6px 14px; justify-content: center; font-size: .8em; color: rgb(var(--ml-text-rgb) / .78); }
.tl-lg { display: inline-flex; align-items: center; gap: 6px; }
.tl-lg i { width: 10px; height: 10px; border-radius: 3px; background: var(--c); flex: none; }
.tl-lg i.ha { background: repeating-linear-gradient(45deg, rgb(var(--ml-text-rgb) / .34) 0 2px, rgb(var(--ml-text-rgb) / .08) 2px 4px); }
.tl-ctl { display: flex; gap: 6px; flex: none; margin-left: auto; }
.tl-btn { width: 30px; height: 30px; padding: 0; display: grid; place-items: center; border-radius: 50%; }
.tl-btn svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.tl-btn[hidden] { display: none; }
.tl-note { text-align: center; font-size: .86em; opacity: .7; }
[data-dc-anim='1'] .tl-ts.fresh .tl-s { transform-box: fill-box; transform-origin: left center; animation: tl-grow .7s cubic-bezier(.2,.8,.2,1) backwards; animation-delay: calc(var(--i, 0) * 70ms); }
[data-dc-anim='1'] .tl-now line, [data-dc-anim='1'] .tl-now circle { animation: tl-now 2.4s ease-in-out infinite; }
@keyframes tl-grow { from { transform: scaleX(0); opacity: 0; } }
@keyframes tl-now { 50% { opacity: .55; } }
`;
