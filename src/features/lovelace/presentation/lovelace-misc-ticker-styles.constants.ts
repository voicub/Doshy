// The stylesheet of doshy-ticker. Animations sit under [data-dc-anim='1'] so Eco and reduced motion draw still.

export const TICKER_CSS = `
.t-head { display: flex; align-items: center; gap: 10px; min-width: 0; }
.t-title { font-weight: 650; flex: 1; min-width: 0; }
.t-badge { display: inline-flex; align-items: center; justify-content: center; min-width: 24px; height: 24px; padding: 0 8px; border-radius: 12px; font-weight: 750; font-size: .85em; color: var(--ml-ink, #fff); background: var(--t-c); flex: none; font-variant-numeric: tabular-nums; border: 0; font-family: inherit; }
button.t-badge { cursor: pointer; }
[data-dc-anim='1'] .t-badge.crit { animation: t-pulse 1.8s ease-in-out infinite; }
@keyframes t-pulse { 0%, 100% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--t-c) 60%, transparent); } 50% { box-shadow: 0 0 0 7px transparent; } }
.t-list { display: flex; flex-direction: column; gap: 8px; }
.t-row { display: flex; align-items: center; gap: 6px; }
.t-item { position: relative; flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; padding: 9px 12px 9px 14px; border-radius: calc(var(--dc-radius) * .6); background: color-mix(in srgb, var(--t-c) 9%, rgb(var(--ml-text-rgb) / .04)); border: 1px solid color-mix(in srgb, var(--t-c) 24%, transparent); overflow: hidden; }
.t-item::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 4px; background: var(--t-c); }
.t-item[data-act] { cursor: pointer; }
.t-ic { flex: none; display: flex; align-items: center; justify-content: center; width: 32px; height: 32px; border-radius: 50%; background: color-mix(in srgb, var(--t-c) 20%, transparent); }
.t-ic .dc-icon { --dc-size: 18px; color: color-mix(in srgb, var(--t-c) 72%, var(--ml-text)); }
.t-body { flex: 1; min-width: 0; }
.t-msg { font-weight: 600; line-height: 1.3; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.t-meta { font-size: .78em; opacity: .7; margin-left: auto; white-space: nowrap; flex: none; }
.t-dismiss { flex: none; width: 30px; height: 30px; border-radius: 50%; border: 0; background: rgb(var(--ml-text-rgb) / .08); color: inherit; cursor: pointer; display: flex; align-items: center; justify-content: center; font: inherit; font-size: 16px; line-height: 1; }
.t-dismiss:hover { background: rgb(var(--ml-text-rgb) / .18); }
.t-more { font-size: .8em; opacity: .65; text-align: center; }
.t-clear { display: flex; align-items: center; justify-content: center; gap: 10px; padding: 14px; color: #3ecf8e; font-weight: 650; }
.t-clear .dc-icon { --dc-size: 22px; color: inherit; }
[data-dc-anim='1'] .t-clear .dc-icon { animation: t-pop .6s cubic-bezier(.3, 1.6, .5, 1) both; }
@keyframes t-pop { from { transform: scale(.4); opacity: 0; } }
.t-rot { position: relative; height: 34px; flex: 1; min-width: 0; }
.t-line { position: absolute; inset: 0; display: flex; align-items: center; gap: 10px; min-width: 0; opacity: 0; pointer-events: none; }
.t-line.cur { opacity: 1; pointer-events: auto; }
[data-dc-anim='1'] .t-line { transition: opacity .5s, transform .5s; transform: translateY(10px); }
[data-dc-anim='1'] .t-line.cur { transform: none; }
.t-clip { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-weight: 600; }
.t-clip.marquee { text-overflow: clip; -webkit-mask: linear-gradient(90deg, #000 92%, transparent); mask: linear-gradient(90deg, #000 92%, transparent); }
.t-clip .t-text { display: inline-block; }
[data-dc-anim='1'] .t-line.cur .marquee .t-text { animation: t-marquee var(--t-dur, 6s) linear 1s 1 forwards; }
@keyframes t-marquee { to { transform: translateX(var(--t-shift, 0)); } }
.t-rotbar { display: flex; align-items: center; gap: 10px; padding: 2px 0; }
.t-ric { flex: none; }
.t-ric .dc-icon { --dc-size: 20px; color: color-mix(in srgb, var(--t-c) 72%, var(--ml-text)); }
`;
