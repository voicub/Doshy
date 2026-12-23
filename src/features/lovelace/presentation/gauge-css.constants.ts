// The stylesheet of the gauge card. Colours come from the Look (`--ml-*`) and from the element styles as `--dc-c`. Motion lives under [data-dc-anim='1'] so Eco stays still.

export const GAUGE_CSS = `
.g { display: flex; flex-direction: column; gap: 6px; height: 100%; min-height: 0; flex: 1; }
.g-head { display: flex; align-items: center; gap: 8px; min-width: 0; }
.g-name { flex: 1; min-width: 0; font-weight: 650; font-size: 1.02em; }
.g-head .g-name { white-space: normal; overflow-wrap: normal; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.g-main { flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; }
.g-svg { width: 100%; height: 100%; max-width: 460px; max-height: 100%; margin: 0 auto; }
.g-svg text { text-anchor: middle; }
.g-val { fill: var(--dc-c, currentColor); font-family: var(--ml-num-font, inherit); font-variant-numeric: var(--ml-num-variant, tabular-nums); font-weight: 700; letter-spacing: -.01em; }
.g-unit { fill: var(--dc-c, currentColor); font-size: max(.46em, calc(var(--k, 1) * 11px)); font-weight: 600; opacity: .72; letter-spacing: 0; }
.g-sec { fill: var(--dc-c, currentColor); opacity: .7; font-size: max(var(--fs, 9px), calc(var(--k, 1) * 11px)); }
.g-lim, .g-tl { fill: var(--dc-c, currentColor); font-size: max(9px, calc(var(--k, 1) * 11px)); opacity: .6; }
.g-tl { font-size: max(8.5px, calc(var(--k, 1) * 10px)); }
.g-halo { paint-order: stroke; stroke: rgb(var(--ml-bg1-rgb) / .55); stroke-width: 3px; stroke-linejoin: round; }
.g-track, .g-arc, .g-ticks path, .g-mark { stroke: var(--dc-c); fill: none; }
.g-arc { filter: drop-shadow(0 0 calc(var(--ml-glow, .3) * 7px) color-mix(in srgb, var(--dc-c) 65%, transparent)); }
.g-arc-g { filter: drop-shadow(0 0 calc(var(--ml-glow, .3) * 6px) rgb(var(--ml-accent-rgb) / .55)); }
.g-fill { stroke: #fff; }
.g-ticks path { stroke-linecap: round; }
.g-mark { stroke-linecap: round; }
.g-tri { fill: var(--dc-c); stroke: none; }
.g-dash { stroke-dasharray: 5 3; }
.g-zone path { fill: none; }
.g-zone-fill rect { stroke: none; }
.g-needle { fill: var(--dc-c); stroke: none; filter: drop-shadow(0 2px 3px rgb(0 0 0 / .35)); }
.g-hub { fill: var(--dc-c); stroke: rgb(var(--ml-bg1-rgb) / .9); stroke-width: 2; }
.g-hub-dot { fill: rgb(var(--ml-bg1-rgb) / .9); }
.g-pip { fill: var(--dc-c); stroke: rgb(var(--ml-bg1-rgb) / .95); stroke-width: 2.5; }
.g-rot { transform-origin: 100px 100px; transform-box: view-box; }
.g-empty { opacity: 0; }
.g-dim { opacity: .35; }
.g-svg [class*='anim-'] { transform-box: fill-box; transform-origin: center; }
.g-glass { stroke: var(--dc-c); }
.g-glass-bg { fill: rgb(var(--ml-text-rgb) / .06); }
.g-shine { fill: rgb(255 255 255 / .2); }
.g-liquid { fill: var(--dc-c); }
.g-wavepath.g-wave-back { opacity: .5; }
.g-wave-back { transform: translateX(-30px); }
.g-bub { fill: rgb(255 255 255 / .35); }
.g-lvl { transform-box: view-box; }
[data-dc-anim='1'] .g-anim { transition: stroke-dashoffset 1.1s cubic-bezier(.25, .8, .25, 1), stroke .6s, opacity .5s, transform 1.1s cubic-bezier(.25, .8, .25, 1); }
[data-dc-anim='1'] .g-rot.g-anim { transition: transform 1.2s cubic-bezier(.2, 1.2, .35, 1), opacity .5s; }
[data-dc-anim='1'] .g-wave-front { animation: g-wave-a 3.4s linear infinite; }
[data-dc-anim='1'] .g-wave-back { animation: g-wave-b 5.2s linear infinite; }
[data-dc-anim='1'] .g-bub { animation: g-rise 4s ease-in infinite; }
@keyframes g-wave-a { from { transform: translateX(0); } to { transform: translateX(-56px); } }
@keyframes g-wave-b { from { transform: translateX(0); } to { transform: translateX(-74px); } }
@keyframes g-rise { 0% { transform: translateY(0); opacity: 0; } 15% { opacity: 1; } 100% { transform: translateY(-70px); opacity: 0; } }
/* linear */
.lin { display: flex; gap: 10px; width: 100%; }
.lin.h { flex-direction: column; justify-content: center; }
.lin.v { flex-direction: row; align-items: stretch; justify-content: center; min-height: 170px; gap: 18px; }
.lin-side { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.lin.v .lin-side { justify-content: center; }
.lin-val { font-size: 2.3em; line-height: 1.05; display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 4px; }
.lin-unit { font-size: .42em; font-weight: 600; opacity: .72; }
.lin-sec { font-size: .86em; opacity: .7; }
.lin-barwrap { position: relative; }
.lin.v .lin-barwrap { width: calc(var(--th) + 34px); }
.lin-track { position: relative; height: var(--th); background: rgb(var(--ml-text-rgb) / .12); overflow: visible; }
.lin.v .lin-track { width: var(--th); height: 100%; }
.lin-fill { position: absolute; inset: 0; border-radius: inherit; transition: none; }
[data-dc-anim='1'] .lin-fill { transition: clip-path 1s cubic-bezier(.25, .8, .25, 1); }
.lin-fill.lin-empty { opacity: 0; }
.lin-fill { box-shadow: 0 0 calc(var(--ml-glow, .3) * 14px) -2px color-mix(in srgb, var(--lc) 60%, transparent); }
.lin-seg { position: absolute; top: 0; bottom: 0; left: var(--a); width: calc(var(--b) - var(--a)); transition: opacity .5s; }
.lin.v .lin-seg { left: 0; right: 0; top: auto; bottom: var(--a); width: auto; height: calc(var(--b) - var(--a)); }
.lin-seg:first-child { border-radius: 999px 0 0 999px; }
.lin-seg:last-of-type { border-radius: 0 999px 999px 0; }
.lin.v .lin-seg:first-child { border-radius: 0 0 999px 999px; }
.lin.v .lin-seg:last-of-type { border-radius: 999px 999px 0 0; }
.lin-band { position: absolute; left: 0; right: 0; bottom: -7px; height: 3px; }
.lin.v .lin-band { left: auto; right: -7px; top: 0; bottom: 0; width: 3px; height: auto; }
.lin-band i { position: absolute; top: 0; bottom: 0; left: var(--a); width: calc(var(--b) - var(--a)); }
.lin.v .lin-band i { left: 0; right: 0; top: auto; bottom: var(--a); height: calc(var(--b) - var(--a)); width: auto; }
.lin-mark { position: absolute; left: calc(var(--f) * 100%); top: -5px; bottom: -5px; width: 3px; margin-left: -1.5px; border-radius: 2px; background: var(--ml-text); pointer-events: auto; }
.lin-mark.extreme { top: auto; bottom: -9px; height: 7px; width: 7px; margin-left: -3.5px; border-radius: 50% 50% 0 50%; transform: rotate(45deg); }
.lin.v .lin-mark { left: -5px; right: -5px; top: auto; bottom: calc(var(--f) * 100%); width: auto; height: 3px; margin: 0 0 -1.5px; }
.lin.v .lin-mark.extreme { left: auto; right: -9px; width: 7px; height: 7px; margin: 0 0 -3.5px; }
.lin-pip { position: absolute; left: calc(var(--f) * 100%); top: 50%; width: calc(var(--th) + 6px); height: calc(var(--th) + 6px); margin: calc((var(--th) + 6px) / -2) 0 0 calc((var(--th) + 6px) / -2); border-radius: 50%; background: var(--ml-text); border: 2px solid rgb(var(--ml-bg1-rgb) / .9); }
.lin.v .lin-pip { left: 50%; top: auto; bottom: calc(var(--f) * 100%); margin: 0 0 calc((var(--th) + 6px) / -2) calc((var(--th) + 6px) / -2); }
.lin-ticks { position: relative; height: 22px; margin-top: 6px; }
.lin.v .lin-ticks { position: absolute; left: calc(var(--th) + 8px); top: 0; bottom: 0; width: 26px; height: auto; margin: 0; }
.tk, .lin-mark { font-style: normal; }
.tk { position: absolute; left: calc(var(--f) * 100%); top: 0; width: 1px; height: 5px; background: rgb(var(--ml-text-rgb) / .4); }
.tk.maj { height: 9px; width: 1.5px; }
.tk b { position: absolute; top: 11px; left: 50%; transform: translateX(-50%); font-size: 11px; font-weight: 500; opacity: .65; }
.lin.v .tk { left: 0; top: auto; bottom: calc(var(--f) * 100%); width: 5px; height: 1px; }
.lin.v .tk.maj { width: 9px; height: 1.5px; }
.lin.v .tk b { top: 50%; left: 13px; transform: translateY(-50%); }
.lin-limits { display: flex; justify-content: space-between; font-size: max(.75em, 11px); opacity: .55; margin-top: 2px; }
.lin.v .lin-limits { display: none; }
/* rings */
.rg { display: flex; flex-direction: column; align-items: center; gap: 8px; width: 100%; height: 100%; min-height: 0; }
.rg-svg { flex: 1; min-height: 0; }
.rg-centre { width: 100%; height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; }
.rg-row { display: flex; align-items: center; gap: .3em; line-height: 1.1; white-space: nowrap; }
.rg-row .dc-icon { --dc-size: 1em; color: var(--rc); }
.rg-val { font-weight: 700; }
.rg-val small { font-size: max(.5em, calc(var(--k, 1) * 11px), 11px); font-weight: 600; opacity: .7; margin-left: 2px; }
.rg-legend { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px 12px; font-size: .85em; }
.rg-key { display: inline-flex; align-items: center; gap: 6px; min-height: 32px; padding: 0 4px; max-width: 100%; min-width: 0; }
.rg-key i { width: 9px; height: 9px; border-radius: 50%; background: var(--rc); flex: none; box-shadow: 0 0 6px var(--rc); }
`;
