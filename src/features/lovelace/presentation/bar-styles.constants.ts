// CSS of the bar card. Growth and smooth value changes only at the full tier: Eco and reduced motion draw still.

export const BAR_CSS = `
.br-rows { display: flex; flex-direction: column; gap: var(--br-gap, 12px); min-width: 0; min-height: 0; flex: 0 1 auto; overflow-y: auto; overscroll-behavior-x: contain; }
.br-cols { display: flex; align-items: flex-end; justify-content: space-around; gap: var(--br-gap, 12px); min-width: 0; padding-top: 4px; }
.br-row { display: flex; align-items: center; gap: 10px; min-width: 0; border-radius: 12px; transition: background .2s; }
.br-row:hover, .br-col:hover { background: rgb(var(--ml-text-rgb) / .05); }
.br-row.above { flex-direction: column; align-items: stretch; gap: 6px; }
.br-row.above .br-track { flex: none; width: 100%; }
.br-head { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; min-width: 0; }
.br-head .br-name { flex: 1 1 5em; white-space: normal; overflow-wrap: anywhere; }
.br-head .dc-grow { display: none; }
.br-head .br-val { margin-left: auto; }
.br-row.left .br-name { flex: 0 0 30%; max-width: 30%; }
.br-row.left .br-val { flex: 0 0 5.4em; text-align: right; }
.br-name { font-weight: 600; min-width: 0; }
.br-val { font-size: .95em; white-space: nowrap; }
.br-row.gone, .br-col.gone { opacity: .55; }
.br-rank { flex: none; width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; font-size: max(11px, .75em); font-weight: 700; background: rgb(var(--ml-text-rgb) / .1); font-variant-numeric: tabular-nums; }
.br-rank.top { background: var(--dc-accent); color: var(--ml-ink, #fff); }
.br-icbox { flex: none; width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; background: color-mix(in srgb, var(--c) 18%, transparent); }
.br-icbox .dc-icon { --dc-size: 18px; color: var(--c); }
.br-track { position: relative; flex: 1; min-width: 0; height: var(--th); border-radius: var(--br-r, 999px); background: rgb(var(--ml-text-rgb) / .1); overflow: hidden; }
.br-bar { position: absolute; left: 0; top: 0; bottom: 0; width: calc(var(--f) * 100%); border-radius: inherit; overflow: hidden; display: flex; align-items: center; justify-content: flex-end; }
.br-bar.bullet { top: 30%; bottom: 30%; border-radius: min(var(--br-r, 999px), 6px); }
.br-bar.stack { gap: 0; }
.br-seg { height: 100%; min-width: 0; box-shadow: inset -1px 0 0 rgb(0 0 0 / .22); }
.br-band { position: absolute; top: 0; bottom: 0; }
.br-tick { position: absolute; top: 0; bottom: 0; width: 1px; background: rgb(var(--ml-text-rgb) / .18); }
.br-target { position: absolute; top: 0; bottom: 0; width: 3px; margin-left: -1.5px; border-radius: 2px; background: var(--ml-text); box-shadow: 0 0 0 1px rgb(var(--ml-bg1-rgb) / .6); }
.br-val.inside { padding: 0 8px; color: var(--ml-ink, #fff); font-size: .78em; font-weight: 700; }
.br-val.after { position: absolute; left: calc(var(--f) * 100%); top: 0; bottom: 0; display: flex; align-items: center; padding: 0 6px; font-size: .78em; font-weight: 700; }
.br-axis { display: flex; align-items: center; gap: 10px; font-size: max(11px, .72em); opacity: .65; }
.br-axis.above { flex-direction: column; align-items: stretch; }
.br-axis-scale { position: relative; flex: 1; height: 1.2em; min-width: 0; }
.br-axis-scale span { position: absolute; transform: translateX(-50%); white-space: nowrap; font-variant-numeric: tabular-nums; }
.br-axis-scale span:first-child { transform: none; }
.br-col { flex: 1 1 0; min-width: 30px; max-width: 120px; display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 4px 2px; border-radius: 12px; }
.br-col .br-track { flex: none; width: var(--th); height: var(--br-h, 180px); }
.br-col .br-bar { top: auto; width: 100%; height: calc(var(--f) * 100%); bottom: 0; align-items: flex-start; justify-content: center; }
.br-col .br-bar.bullet { left: 30%; right: 30%; width: auto; }
.br-col .br-bar.stack { flex-direction: column-reverse; }
.br-col .br-seg { width: 100%; height: auto; box-shadow: inset 0 1px 0 rgb(0 0 0 / .22); }
.br-col .br-band { left: 0; right: 0; top: auto; bottom: auto; }
.br-col .br-tick { top: auto; bottom: auto; left: 0; right: 0; width: auto; height: 1px; }
.br-col .br-target { top: auto; bottom: auto; left: 0; right: 0; width: auto; height: 3px; margin: 0; }
.br-col .br-name { font-size: .78em; max-width: 100%; text-align: center; }
.br-col .br-val { font-size: .82em; }
.br-cols.tight .br-val { white-space: normal; text-align: center; line-height: 1.1; min-height: 2.2em; display: flex; align-items: flex-end; justify-content: center; }
.br-cols.tight { gap: min(var(--br-gap, 12px), 4px); }
.br-cols.tight .br-col { min-width: 0; padding-inline: 0; }
.br-cols.tight .br-col .br-track { width: min(var(--th), 100%); }
.br-cols.tight .br-icbox { width: min(32px, 100%); height: min(32px, 100%); aspect-ratio: 1; }
.br-cols.tight .br-icbox .dc-icon { --dc-size: min(18px, 70%); }
.br-cols.tighter .br-val { writing-mode: vertical-rl; min-height: 3.4em; }
.br-cols.tight .br-name { writing-mode: vertical-rl; text-align: start; max-width: none; height: 6em; }
[data-dc-anim='1'] .br-bar { transition: width .7s cubic-bezier(.2,.8,.2,1), height .7s cubic-bezier(.2,.8,.2,1), background .3s; animation: br-grow-x .9s calc(var(--i, 1) * 55ms) cubic-bezier(.2,.8,.2,1) backwards; }
[data-dc-anim='1'] .br-col .br-bar { animation-name: br-grow-y; }
[data-dc-anim='1'] .br-target { transition: left .6s, bottom .6s; }
@keyframes br-grow-x { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0 0 0 0); } }
@keyframes br-grow-y { from { clip-path: inset(100% 0 0 0); } to { clip-path: inset(0 0 0 0); } }
`;
