// The stylesheet of doshy-energy-flow: nodes, lines, particles (CSS offset-path, only at the full tier), orbit, Sankey bands and the compact row. Colours come from `--c` (a node
// or a flow) so the same rules serve every layout.

export const ENERGY_FLOW_CSS = `
.ef-title { display: flex; align-items: center; gap: 8px; min-width: 0; }
.ef-title .dc-title { white-space: normal; overflow-wrap: anywhere; }
.ef-stage { position: relative; margin: 0 auto; max-width: 100%; }
.ef-lines, .ef-sankey { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
.ef-track { fill: none; stroke: var(--dc-c, var(--c)); stroke-width: var(--w, 2); stroke-linecap: round; opacity: .16; transition: stroke-width .5s, opacity .5s; }
.ef-track.idle { stroke-width: 1.5; stroke: rgb(var(--ml-text-rgb) / 1); opacity: .12; stroke-dasharray: 2 5; }
.ef-core { fill: none; stroke: var(--dc-c, var(--c)); stroke-width: calc(var(--w, 2) * .42); stroke-linecap: round; opacity: .55; transition: stroke-width .5s; }
.ef-arrow { fill: none; stroke: var(--dc-c, var(--c)); stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
.ef-elabel { font-size: 11px; font-weight: 700; font-family: var(--ml-num-font, inherit); fill: var(--dc-text); paint-order: stroke; stroke: rgb(var(--ml-bg1-rgb) / .85); stroke-width: 3.5px; text-anchor: middle; dominant-baseline: central; }
.ef-particles { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
.ef-p { position: absolute; left: 0; top: 0; width: var(--sz, 5px); height: var(--sz, 5px); margin: calc(var(--sz, 5px) / -2) 0 0 calc(var(--sz, 5px) / -2); border-radius: 50%; background: var(--c); box-shadow: 0 0 calc(var(--sz, 5px) * 1.8) var(--c); offset-rotate: 0deg; offset-distance: 0%; opacity: 0; will-change: offset-distance; }
[data-dc-anim='1'] .ef-p { animation: ef-travel var(--dur, 4s) linear infinite; }
@keyframes ef-travel { 0% { offset-distance: 0%; opacity: 0; } 12% { opacity: var(--po, 1); } 88% { opacity: var(--po, 1); } 100% { offset-distance: 100%; opacity: 0; } }
.ef-node { position: absolute; width: calc(var(--r) * 2 + 40px); transform: translate(-50%, calc(var(--r) * -1)); display: flex; flex-direction: column; align-items: center; gap: 4px; text-align: center; z-index: 2; border-radius: 14px; outline-offset: 2px; }
.ef-disc { position: relative; width: calc(var(--r) * 2); height: calc(var(--r) * 2); border-radius: 50%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; background: color-mix(in srgb, var(--c) 14%, rgb(var(--ml-bg1-rgb) / .72)); border: 2px solid color-mix(in srgb, var(--c) 78%, transparent); box-shadow: 0 0 calc(var(--ml-glow, .4) * 24px) -4px color-mix(in srgb, var(--c) 60%, transparent), inset 0 0 14px -6px color-mix(in srgb, var(--c) 40%, transparent); transition: border-color .4s, box-shadow .4s, background .4s; }
.ef-node.idle .ef-disc { border-color: color-mix(in srgb, var(--c) 36%, transparent); box-shadow: none; }
.ef-node.idle .ef-val { opacity: .6; }
.ef-ic { display: flex; color: var(--c); }
.ef-ic .dc-icon { --dc-size: calc(var(--r) * .62); color: var(--ic, var(--c)); }
.ef-val { font-family: var(--ml-num-font, inherit); font-variant-numeric: var(--ml-num-variant, tabular-nums); font-weight: 750; font-size: max(11px, calc(var(--r) * .36)); line-height: 1.05; white-space: nowrap; letter-spacing: -.02em; }
.ef-val small { font-size: max(11px, .72em); font-weight: 600; opacity: .72; margin-left: 1px; letter-spacing: 0; }
.ef-node.tiny .ef-val, .ef-node.tiny .ef-name { display: none; }
.ef-node.tiny .ef-ic .dc-icon { --dc-size: calc(var(--r) * 1.15); }
.ef-name { font-size: max(11px, .78em); opacity: .85; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; line-height: 1.2; }
.ef-ring { position: absolute; inset: -7px; width: calc(100% + 14px); height: calc(100% + 14px); transform: rotate(-90deg); pointer-events: none; overflow: visible; }
.ef-ring circle { fill: none; stroke-linecap: round; }
.ef-ring-bg { stroke: rgb(var(--ml-text-rgb) / .14); stroke-width: 4; }
.ef-ring-fg { stroke: var(--dc-c, var(--c)); stroke-width: 4; transition: stroke-dasharray .8s ease; }
.ef-badge { position: absolute; right: -2px; top: -2px; width: 16px; height: 16px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: var(--c); color: var(--ml-ink, #000); }
.ef-badge .dc-icon { --dc-size: 11px; color: inherit; }
.ef-stats { display: flex; flex-wrap: wrap; gap: 6px 8px; justify-content: center; }
.ef-chip { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px 4px 8px; border-radius: 999px; background: rgb(var(--ml-text-rgb) / .07); border: 1px solid rgb(var(--ml-text-rgb) / .13); font-size: .82em; white-space: nowrap; }
.ef-chip b { font-family: var(--ml-num-font, inherit); font-variant-numeric: var(--ml-num-variant, tabular-nums); font-weight: 750; }
.ef-chip .ef-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--c); box-shadow: 0 0 8px var(--c); flex: none; }
.ef-legend { display: flex; flex-wrap: wrap; gap: 4px 12px; justify-content: center; font-size: .78em; opacity: .85; }
.ef-legend span { display: inline-flex; align-items: center; gap: 5px; }
.ef-legend i { width: 8px; height: 8px; border-radius: 50%; background: var(--c); }
.ef-empty { text-align: center; opacity: .75; padding: 22px 12px; font-size: .92em; }
/* orbit */
.ef-ring-track { fill: none; stroke: rgb(var(--ml-text-rgb) / .14); stroke-width: 1.5; stroke-dasharray: 3 6; }
.ef-orbit { position: absolute; border-radius: 50%; pointer-events: none; }
[data-dc-anim='1'] .ef-orbit { animation: ef-orbit var(--dur, 20s) linear infinite; }
@keyframes ef-orbit { to { transform: rotate(360deg); } }
.ef-op { position: absolute; left: 50%; top: 50%; width: var(--sz, 6px); height: var(--sz, 6px); margin: calc(var(--sz, 6px) / -2); border-radius: 50%; background: var(--c); box-shadow: 0 0 calc(var(--sz, 6px) * 1.8) var(--c); }
/* sankey */
.ef-band { fill: var(--dc-c, var(--c)); stroke: none; opacity: .5; }
.ef-tex { fill: none; stroke: #fff; stroke-opacity: .42; stroke-dasharray: 7 19; stroke-linecap: round; }
[data-dc-anim='1'] .ef-tex { animation: ef-tex 1.3s linear infinite; }
@keyframes ef-tex { to { stroke-dashoffset: -26; } }
.ef-bar { fill: var(--c); }
.ef-slabel { position: absolute; z-index: 2; display: flex; flex-direction: column; gap: 0; font-size: max(11px, .78em); line-height: 1.2; min-width: 0; }
.ef-slabel .ef-val { font-size: 1.15em; }
.ef-slabel .ef-name { font-size: 1em; }
.ef-slabel.mid { background: rgb(var(--ml-bg1-rgb) / .72); padding: 2px 7px; border-radius: 9px; border: 1px solid rgb(var(--ml-text-rgb) / .1); }
.ef-slabel.right { align-items: flex-end; text-align: right; }
/* compact */
.ef-compact { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px 4px; }
.ef-cchip { display: inline-flex; align-items: center; gap: 7px; padding: 6px 12px 6px 8px; border-radius: 999px; background: color-mix(in srgb, var(--c) 13%, rgb(var(--ml-bg1-rgb) / .6)); border: 1.5px solid color-mix(in srgb, var(--c) 60%, transparent); white-space: nowrap; min-width: 0; }
.ef-cchip .dc-icon { --dc-size: 20px; color: var(--ic, var(--c)); }
.ef-cchip .ef-val { font-size: 1em; }
.ef-cchip.idle { opacity: .72; }
.ef-cname { font-size: max(11px, .72em); opacity: .75; display: block; line-height: 1; overflow: visible; text-overflow: clip; max-width: none; }
.ef-cchip { flex: 0 0 auto; max-width: 100%; }
.ef-carrow { position: relative; width: 38px; height: 12px; color: var(--c); flex: none; opacity: .9; }
.ef-carrow::before { content: ''; position: absolute; left: 0; right: 7px; top: 5px; height: 2px; border-radius: 2px; background: color-mix(in srgb, var(--c) 40%, transparent); }
.ef-carrow.idle { opacity: .35; }
.ef-carrow::after { content: ''; position: absolute; right: 0; top: 1px; width: 8px; height: 8px; border-top: 2.2px solid currentColor; border-right: 2.2px solid currentColor; transform: rotate(45deg); }
.ef-carrow i { position: absolute; top: 4px; left: 0; width: 4px; height: 4px; border-radius: 50%; background: var(--c); box-shadow: 0 0 6px var(--c); opacity: 0; }
[data-dc-anim='1'] .ef-carrow i { animation: ef-carrow var(--dur, 1.6s) linear infinite; }
@keyframes ef-carrow { 0% { left: 0; opacity: 0; } 15% { opacity: 1; } 85% { opacity: 1; } 100% { left: 30px; opacity: 0; } }
.ef-cgroup { display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
.ef-cgroup.wrap { flex-wrap: wrap; }
.ef-dir { display: inline-block; width: 0; height: 0; margin-right: 4px; border-top: 4px solid transparent; border-bottom: 4px solid transparent; border-left: 6px solid var(--c); vertical-align: middle; }
.ef-dir.out { border-left: 0; border-right: 6px solid var(--c); }
@media (prefers-reduced-motion: reduce) { .ef-p, .ef-orbit, .ef-tex, .ef-carrow i { animation: none !important; } }
`;
