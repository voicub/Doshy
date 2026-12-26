// The stylesheet of doshy-weather: the orb scenes, the readings, the chips, the compass and the forecast curve. Animation only under [data-dc-anim='1'].

export const WEATHER_CSS = `
.wx { display: flex; flex-direction: column; gap: 16px; min-width: 0; container-type: inline-size; }
.wx-head { display: flex; align-items: center; gap: 8px; font-size: .9em; font-weight: 650; opacity: .85; min-width: 0; }
.wx-top.row { flex-direction: row; text-align: left; gap: 14px; }
.wx-now.left { align-items: flex-start; flex: 1; }
.wx-place { align-self: flex-start; max-width: 40%; }
.wx-orbwrap { border-radius: 50%; flex: none; }
.wx-top { display: flex; flex-direction: column; align-items: center; gap: 12px; text-align: center; min-width: 0; }
.wx.wide .wx-top { flex-direction: row; align-items: center; gap: 28px; text-align: left; }
.wx-now { display: flex; flex-direction: column; gap: 4px; min-width: 0; align-items: inherit; }
.wx.wide .wx-now { align-items: flex-start; flex: 1; }
.wx-temp { font-size: 3.6em; font-weight: 800; line-height: 1; letter-spacing: -.03em; font-family: var(--ml-num-font, inherit); font-variant-numeric: tabular-nums; }
.wx-unit { font-size: .38em; font-weight: 650; opacity: .65; vertical-align: top; position: relative; top: .35em; margin-left: .06em; letter-spacing: 0; }
.wx-cond { font-size: 1.15em; font-weight: 650; }
.wx-feels { font-size: .9em; opacity: .7; }
.wx-chips { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
.wx.wide .wx-chips { justify-content: flex-start; }
.wx-chip { display: inline-flex; align-items: center; gap: 6px; padding: 5px 11px 5px 8px; border-radius: 99px; background: rgb(var(--ml-text-rgb) / .08); border: 1px solid rgb(var(--ml-text-rgb) / .14); font-size: .86em; font-weight: 600; white-space: nowrap; font-variant-numeric: tabular-nums; }
.wx-chip .mi { width: 17px; height: 17px; opacity: .8; }
.wx-chip .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--uvc, var(--dc-accent)); box-shadow: 0 0 8px var(--uvc, var(--dc-accent)); flex: none; }
.wx-chip small { font-size: .92em; opacity: .7; font-weight: 500; }
.wx-compass { width: min(var(--dc-size, 100px), 100cqw); height: auto; aspect-ratio: 1; flex: none; }
.wx-wind { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 12px; min-width: 0; max-width: 100%; }
.wx-wind-txt { display: flex; flex-direction: column; gap: 1px; min-width: 0; overflow-wrap: anywhere; }
.wx-wind-txt b { font-size: 1.15em; }
.wx-wind-txt small { opacity: .65; }
/* the orb */
.wx-orb { --o: min(150px, 100cqw); position: relative; width: var(--o); height: var(--o); border-radius: 50%; overflow: hidden; flex: none; background: radial-gradient(circle at 32% 26%, var(--g1), var(--g2) 58%, var(--g3) 100%); box-shadow: inset -10px -14px 30px rgb(0 0 0 / .3), inset 6px 8px 18px rgb(255 255 255 / .2), 0 24px 44px -18px color-mix(in srgb, var(--g2) 75%, transparent); }
.wx-orb::after { content: ''; position: absolute; inset: 0; border-radius: 50%; background: radial-gradient(58% 38% at 34% 17%, rgb(255 255 255 / .4), transparent 72%); pointer-events: none; }
.wx-orb.k-sun { box-shadow: inset -10px -14px 30px rgb(0 0 0 / .2), inset 6px 8px 18px rgb(255 255 255 / .3), 0 0 64px -6px rgb(255 170 60 / .6); }
.wx-orb.small { --o: 52px; box-shadow: inset -3px -4px 10px rgb(0 0 0 / .3), 0 6px 14px -6px rgb(0 0 0 / .5); }
.wx-orb.mid { --o: 84px; box-shadow: inset -5px -7px 16px rgb(0 0 0 / .3), 0 10px 22px -10px rgb(0 0 0 / .5); }
.wx-art { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
[data-dc-anim='1'] .sun-rays { animation: wx-spin 70s linear infinite; }
[data-dc-anim='1'] .sun-core { animation: wx-pulse 4.5s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
[data-dc-anim='1'] .cl1 { animation: wx-drift 14s ease-in-out infinite alternate; }
[data-dc-anim='1'] .cl2 { animation: wx-drift 19s ease-in-out infinite alternate-reverse; }
[data-dc-anim='1'] .cl3 { animation: wx-drift 24s ease-in-out infinite alternate; }
[data-dc-anim='1'] .drop { animation: wx-fall .9s linear infinite; animation-delay: var(--d); opacity: 0; }
[data-dc-anim='1'] .flake { animation: wx-snow 4.2s linear infinite; animation-delay: var(--d); opacity: 0; }
[data-dc-anim='1'] .star { animation: wx-twinkle 3.2s ease-in-out infinite; animation-delay: var(--d); }
[data-dc-anim='1'] .bolt { animation: wx-flash 5s linear infinite; opacity: 0; }
[data-dc-anim='1'] .fogband { animation: wx-drift 12s ease-in-out infinite alternate; }
[data-dc-anim='1'] .fogband.b1 { animation-duration: 17s; animation-direction: alternate-reverse; }
[data-dc-anim='1'] .fogband.b2 { animation-duration: 22s; }
[data-dc-anim='1'] .gust { animation: wx-gust 3s ease-in-out infinite; }
[data-dc-anim='1'] .gust.g2 { animation-delay: .8s; }
[data-dc-anim='1'] .gust.g3 { animation-delay: 1.6s; }
[data-dc-anim='1'] .wx-orb.k-sun { animation: wx-glow 5s ease-in-out infinite; }
@keyframes wx-spin { to { transform: rotate(360deg); } }
@keyframes wx-pulse { 50% { transform: scale(1.07); } }
@keyframes wx-drift { from { transform: translateX(-7px); } to { transform: translateX(8px); } }
@keyframes wx-fall { 0% { transform: translate(0, 0); opacity: 0; } 15% { opacity: .95; } 100% { transform: translate(-6px, 56px); opacity: 0; } }
@keyframes wx-snow { 0% { transform: translate(0, 0); opacity: 0; } 12% { opacity: .95; } 50% { transform: translate(var(--sw), 26px); } 100% { transform: translate(calc(var(--sw) * -1), 56px); opacity: 0; } }
@keyframes wx-twinkle { 50% { opacity: .25; } }
@keyframes wx-flash { 0%, 86%, 100% { opacity: 0; } 88% { opacity: 1; } 90% { opacity: .15; } 92% { opacity: 1; } 96% { opacity: 0; } }
@keyframes wx-gust { 0% { transform: translateX(-12px); opacity: 0; } 40% { opacity: .9; } 100% { transform: translateX(14px); opacity: 0; } }
@keyframes wx-glow { 50% { box-shadow: inset -10px -14px 30px rgb(0 0 0 / .2), inset 6px 8px 18px rgb(255 255 255 / .3), 0 0 84px 2px rgb(255 170 60 / .75); } }
/* the forecast */
.wx-fc { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.wx-sec { font-size: .8em; letter-spacing: .09em; text-transform: uppercase; opacity: .6; font-weight: 700; }
.wx-scroll { overflow-x: auto; overflow-y: hidden; overscroll-behavior-x: contain; scrollbar-width: thin; scrollbar-color: rgb(var(--ml-text-rgb) / .25) transparent; padding-bottom: 2px; }
.wx-grid { display: grid; grid-auto-flow: column; }
.wx-cell { display: flex; flex-direction: column; align-items: center; gap: 2px; font-size: .82em; min-width: 0; }
.wx-cell.now .wx-dl { color: var(--dc-accent-text); font-weight: 800; }
.wx-dl { font-weight: 650; opacity: .88; white-space: nowrap; }
.wx-ic { width: var(--dc-size, 28px); height: var(--dc-size, 28px); display: block; margin: 2px 0; }
.wx-pr { opacity: .75; min-height: 1.2em; color: var(--pc, #3d93e6); font-variant-numeric: tabular-nums; }
.wx-plot { display: block; overflow: visible; }
.wx-t { fill: var(--dc-c, currentColor); font-size: 12px; font-weight: 700; font-variant-numeric: tabular-nums; text-anchor: middle; }
.wx-t.lo { opacity: .65; font-weight: 600; }
.wx-line { fill: none; stroke-linecap: round; stroke-linejoin: round; stroke: var(--dc-c, var(--dc-accent)); stroke-width: 2.6; }
[data-dc-anim='1'] .wx-line.draw { stroke-dasharray: 1; stroke-dashoffset: 1; animation: wx-draw 1.3s ease-out forwards; }
@keyframes wx-draw { to { stroke-dashoffset: 0; } }
.wx-dot { fill: var(--ml-bg2, #1c1c1c); stroke: var(--dc-c, var(--dc-accent)); stroke-width: 2; }
.wx-bar { fill: var(--dc-c, #3d93e6); }
.wx-frost { stroke: rgb(var(--ml-text-rgb) / .25); stroke-dasharray: 3 4; stroke-width: 1; }
.wx-empty { font-size: .85em; opacity: .6; padding: 6px 0; }
@container (max-width: 240px) {
  .wx-top.row { flex-direction: column; align-items: center; text-align: center; }
  .wx-now.left { align-items: center; }
  .wx-place { align-self: center; max-width: 100%; }
  .wx-orb.small { --o: 40px; }
}
@container (max-width: 90px) { .wx-compass text { font-size: 18px; } }
`;
