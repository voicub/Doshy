// The stylesheet of the glowing light orb, shared by the Lights and Room cards. Variables per light (set on `.li`): --orb-c the colour, --lvl 0..1 the glow strength, --pct 0..100
// the brightness, --ink the colour of the icon on top of the lit orb. The slow glow pulse is under [data-dc-anim='1'] so Eco and reduced motion stay still.

export const ORB_CSS = `
.li { position: relative; --orb-c: var(--dc-accent); --lvl: 0; --pct: 0; --ink: #fff; }
.li .act { position: relative; display: flex; align-items: center; min-width: 0; outline-offset: 2px; border-radius: inherit; }
.li .act:focus-visible { outline: 2px solid var(--dc-accent); }
.orb { position: relative; width: var(--orb-size); height: var(--orb-size); flex: none; }
.orb-halo { position: absolute; inset: calc(var(--orb-size) * -.6); border-radius: 50%; pointer-events: none; opacity: 0; z-index: 0; transition: opacity .45s, background .45s;
  background: radial-gradient(circle, color-mix(in srgb, var(--orb-c) calc(var(--lvl) * 58%), transparent) 0%, color-mix(in srgb, var(--orb-c) calc(var(--lvl) * 18%), transparent) 38%, transparent 66%); }
.li.on .orb-halo { opacity: 1; }
.orb-core { position: absolute; inset: 0; z-index: 1; border-radius: 50%; display: flex; align-items: center; justify-content: center; transition: background .45s, box-shadow .45s, transform .2s, opacity .45s;
  background: radial-gradient(circle at 34% 28%, rgb(var(--ml-text-rgb) / .17), rgb(var(--ml-text-rgb) / .05) 64%);
  border: 1px solid rgb(var(--ml-text-rgb) / .16); box-shadow: inset 0 -6px 14px rgb(0 0 0 / .16), inset 0 3px 8px rgb(255 255 255 / .06); }
.li.on .orb-core { opacity: calc(.66 + var(--lvl) * .34); border-color: color-mix(in srgb, var(--orb-c) 60%, #fff);
  background: radial-gradient(circle at 34% 26%, color-mix(in srgb, #fff 58%, var(--orb-c)) 0%, var(--orb-c) 46%, color-mix(in srgb, var(--orb-c) 60%, #000) 100%);
  box-shadow: inset 0 -8px 16px rgb(0 0 0 / .22), inset 0 6px 12px rgb(255 255 255 / .38), 0 0 calc(8px + var(--lvl) * 30px) calc(var(--lvl) * 3px) color-mix(in srgb, var(--orb-c) calc(30% + var(--lvl) * 40%), transparent); }
.li.gone .orb-core { opacity: .4; border-style: dashed; }
.li .act:active .orb-core, .li .act.dragging .orb-core { transform: scale(1.06); }
.orb .dc-icon { --dc-size: calc(var(--orb-size) * .42); color: rgb(var(--ml-text-rgb) / .62); transition: color .3s; }
.li.on .orb .dc-icon { color: var(--ink); filter: drop-shadow(0 1px 1.5px rgb(0 0 0 / .25)); }
.orb-ring { position: absolute; inset: -5px; z-index: 2; border-radius: 50%; pointer-events: none; --ring-w: 3px; opacity: .85;
  background: conic-gradient(var(--ring-c, var(--orb-c)) calc(var(--pct) * 1%), rgb(var(--ml-text-rgb) / .12) 0);
  -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - var(--ring-w) - 1px), #000 calc(100% - var(--ring-w)));
  mask: radial-gradient(farthest-side, transparent calc(100% - var(--ring-w) - 1px), #000 calc(100% - var(--ring-w))); transition: opacity .3s; }
.li:not(.on) .orb-ring { opacity: .35; background: rgb(var(--ml-text-rgb) / .12); }
.li-name { font-weight: 650; font-size: .88em; max-width: 100%; }
.li-level { font-size: .8em; opacity: .72; font-variant-numeric: tabular-nums; }
.li.on .li-level { opacity: .9; }
/* orbs layout */
.orbs { display: flex; flex-wrap: wrap; justify-content: center; gap: 14px 10px; padding: 10px 0 2px; }
.orbs .li { width: calc(var(--orb-size) + 30px); border-radius: 18px; }
.orbs .act { flex-direction: column; gap: 8px; text-align: center; padding: 6px 0 4px; }
.orbs .li-text { display: flex; flex-direction: column; align-items: center; gap: 1px; max-width: 100%; }
/* list and grid: the row fills with the colour up to the brightness */
.rows, .tiles { display: grid; gap: 8px; }
.rows { grid-template-columns: 1fr; }
.tiles { grid-template-columns: repeat(var(--cols, 2), minmax(0, 1fr)); }
.rows .li, .tiles .li { display: flex; align-items: center; min-height: 56px; overflow: hidden; border-radius: calc(var(--dc-radius) * .7); background: rgb(var(--ml-text-rgb) / .06); border: 1px solid rgb(var(--ml-text-rgb) / .1); transition: border-color .3s, background .3s; }
.rows .li::before, .tiles .li::before { content: ''; position: absolute; inset: 0 auto 0 0; width: 0; pointer-events: none; transition: width .35s cubic-bezier(.2,.8,.2,1);
  background: linear-gradient(90deg, color-mix(in srgb, var(--orb-c) 36%, transparent), color-mix(in srgb, var(--orb-c) 14%, transparent)); }
.rows .li.on::before, .tiles .li.on::before { width: calc(var(--pct) * 1%); }
.rows .li.on, .tiles .li.on { border-color: color-mix(in srgb, var(--orb-c) 40%, transparent); }
.rows .act, .tiles .act { flex: 1; gap: 12px; padding: 8px 12px 8px 8px; --orb-size: 40px; touch-action: pan-y; }
.rows .act.dragging::before, .tiles .act.dragging::before { transition: none; }
.rows .li.dragging::before, .tiles .li.dragging::before { transition: none; }
.rows .li-text, .tiles .li-text { min-width: 0; flex: 1; display: flex; flex-direction: column; }
.rows .li-name, .tiles .li-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tiles .act { flex-direction: column; align-items: flex-start; gap: 10px; padding: 12px; }
.tiles .li-text { width: 100%; }
/* chips */
.chips { display: flex; flex-wrap: wrap; gap: 8px; }
.chips .li { display: inline-flex; align-items: center; border-radius: 999px; background: rgb(var(--ml-text-rgb) / .07); border: 1px solid rgb(var(--ml-text-rgb) / .12); transition: border-color .3s, background .3s; }
.chips .li.on { background: color-mix(in srgb, var(--orb-c) 16%, transparent); border-color: color-mix(in srgb, var(--orb-c) 45%, transparent); }
.chips .act { gap: 8px; padding: 5px 12px 5px 5px; --orb-size: 24px; border-radius: 999px; }
.chips .orb-ring { display: none; }
.chips .orb-halo { inset: -10px; }
.chips .li-text { display: flex; gap: 6px; align-items: baseline; }
.chips .li-name { font-size: .85em; }
/* the dim gesture: vertical on orbs, horizontal on rows and tiles */
.act[data-drag][data-axis='y'] { touch-action: pan-x; }
.act[data-drag][data-axis='x'] { touch-action: pan-y; }
@media (pointer: coarse) { .chips .act::before { content: ''; position: absolute; inset: min(0px, calc((100% - 44px) / 2)) 0; } }
/* glow pulse of lit lights, full tier only */
[data-dc-anim='1'] .pulse .li.on .orb-halo { animation: li-glow calc(3.6s * var(--dc-speed, 1)) ease-in-out infinite; animation-delay: var(--d, 0s); }
@keyframes li-glow { 50% { transform: scale(1.14); opacity: .62; } }
`;
