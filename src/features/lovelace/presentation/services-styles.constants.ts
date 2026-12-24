// The CSS of doshy-services. Colours: the status dot is green, red or a dashed grey ring (never colour alone: the word is always beside it, and the shapes differ). No loops: the only
// motion is a short transition of the bars, and only at the full performance tier.
export const SERVICES_CSS = `
.dc-body { --sv-ok: #35c26a; --sv-bad: #ff5a5f; --sv-warn: #ffb020; --sv-gone: rgb(var(--ml-text-rgb) / .55); }
.sv-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px 14px; min-width: 0; }
.sv-title { font-weight: 650; min-width: 0; }
.sv-sum { display: inline-flex; align-items: center; flex-wrap: wrap; gap: 6px 10px; font-weight: 650; min-width: 0; }
.sv-attn { font-weight: 600; font-size: max(11px, .85em); white-space: nowrap; padding: 2px 10px; border-radius: 999px; border: 1px solid color-mix(in srgb, var(--sv-c) 60%, transparent); background: color-mix(in srgb, var(--sv-c) 14%, transparent); }
.sv-attn.warn { --sv-c: var(--sv-warn); }
.sv-attn.bad { --sv-c: var(--sv-bad); }
.sv-attn.gone { --sv-c: var(--sv-gone); }
.st-running { --sv-c: var(--sv-ok); }
.st-stopped { --sv-c: var(--sv-bad); }
.st-unavailable { --sv-c: var(--sv-gone); }
.sv-led { flex: none; width: 10px; height: 10px; border-radius: 50%; background: var(--sv-c); box-shadow: 0 0 calc(var(--ml-glow, .4) * 10px) color-mix(in srgb, var(--sv-c) 70%, transparent); }
.st-stopped .sv-led, .sv-led.st-stopped { border-radius: 2px; }
.st-unavailable .sv-led, .sv-led.st-unavailable { background: transparent; border: 2px dashed var(--sv-c); box-shadow: none; }
.sv-g { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.sv-body { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
.sv-gh { display: flex; align-items: center; flex-wrap: wrap; gap: 2px 8px; min-width: 0; font-weight: 650; font-size: .9em; letter-spacing: .02em; }
.sv-gh .dc-icon { --dc-size: 18px; }
.sv-gh .sv-gn { min-width: 0; overflow-wrap: anywhere; }
.sv-gc { margin-left: auto; flex: none; font-size: max(11px, .8em); font-weight: 500; opacity: .8; white-space: nowrap; }
.sv-rows { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.sv-grid { display: grid; gap: 10px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 156px), 1fr)); }
.sv-grid.fixed { grid-template-columns: repeat(var(--sv-cols, 2), minmax(0, 1fr)); }
.sv-row, .sv-tile { position: relative; display: flex; align-items: center; gap: 12px; min-width: 0; min-height: 44px; padding: 8px 12px; cursor: pointer; touch-action: manipulation; border-radius: calc(var(--dc-radius) * .6); background: rgb(var(--ml-text-rgb) / .06); border: 1px solid rgb(var(--ml-text-rgb) / .12); }
.sv-row.st-stopped, .sv-tile.st-stopped { border-color: color-mix(in srgb, var(--sv-c) 55%, transparent); background: color-mix(in srgb, var(--sv-c) 10%, rgb(var(--ml-text-rgb) / .04)); }
.sv-row.st-unavailable, .sv-tile.st-unavailable { border-style: dashed; }
.sv-row.st-unavailable .dc-icon, .sv-tile.st-unavailable .dc-icon { opacity: .6; }
.sv-main { display: flex; flex-direction: column; gap: 3px; min-width: 0; flex: 1 1 120px; }
.sv-name { font-weight: 650; min-width: 0; }
.sv-row .sv-name.dc-ellipsis, .sv-tile .sv-name.dc-ellipsis { white-space: normal; overflow: visible; text-overflow: clip; overflow-wrap: anywhere; }
.sv-st { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 8px; min-width: 0; font-size: max(11px, .82em); }
.sv-stw { opacity: .9; }
.sv-upd { display: inline-flex; align-items: center; gap: 4px; min-width: 0; font-weight: 600; font-size: inherit; color: color-mix(in srgb, var(--sv-warn) 70%, var(--ml-text)); }
.sv-upd .dc-icon { --dc-size: 14px; color: inherit; }
.sv-read { display: flex; align-items: flex-start; gap: 12px; flex: none; }
.sv-r { display: flex; flex-direction: column; gap: 3px; min-width: 56px; font-variant-numeric: var(--ml-num-variant, tabular-nums); }
.sv-rl { font-size: max(11px, .8em); opacity: .75; white-space: nowrap; }
.sv-rv { font-weight: 650; font-size: .92em; white-space: nowrap; }
.sv-r.gone .sv-rv { opacity: .6; }
.sv-bar { display: block; height: 4px; border-radius: 3px; overflow: hidden; background: rgb(var(--ml-text-rgb) / .14); }
.sv-bar i { display: block; height: 100%; border-radius: inherit; background: var(--dc-accent); }
.sv-r.lvl-warn .sv-bar i { background: var(--sv-warn); }
.sv-r.lvl-alert .sv-bar i { background: var(--sv-bad); }
[data-dc-anim='1'] .sv-bar i { transition: width .5s ease-out; }
.sv-row.narrow { flex-wrap: wrap; row-gap: 6px; }
.sv-row.narrow .sv-read { flex: 1 1 100%; flex-wrap: wrap; justify-content: flex-start; gap: 8px 14px; }
.sv-row.narrow .sv-r { flex: 1 1 56px; }
.sv-tile { flex-direction: column; align-items: stretch; gap: 8px; padding: 10px 12px; }
.sv-top { display: flex; align-items: center; gap: 8px; min-width: 0; }
.sv-tile .sv-read { flex-direction: column; align-items: stretch; gap: 8px; }
.sv-tile .sv-r { flex-direction: row; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 2px 8px; }
.sv-tile .sv-r .sv-bar { flex: 1 1 100%; }
/* a card about half a phone wide: readings are one wrapped line of label and value, no bars, so a long list stays short */
.tight .sv-read { flex-direction: row; flex-wrap: wrap; gap: 2px 10px; }
.tight .sv-row.narrow .sv-r, .tight .sv-r { flex: none; flex-direction: row; align-items: baseline; gap: 4px; min-width: 0; }
.tight .sv-bar { display: none; }
.tight .sv-row { gap: 8px; padding: 6px 10px; }
.tight .sv-row .dc-icon { display: none; }
.sv-dots { display: flex; flex-wrap: wrap; gap: 2px; }
.sv-dot { display: inline-flex; align-items: center; justify-content: center; min-width: 32px; min-height: 40px; cursor: pointer; touch-action: manipulation; border-radius: 10px; }
@media (pointer: coarse) { .sv-dot { min-width: 44px; min-height: 44px; } }
.sv-dot .sv-led { width: 14px; height: 14px; }
.sv-scroll { overflow-x: auto; overscroll-behavior-x: contain; -webkit-overflow-scrolling: touch; touch-action: pan-x pan-y; border-radius: calc(var(--dc-radius) * .6); border: 1px solid rgb(var(--ml-text-rgb) / .12); }
.sv-t { border-collapse: collapse; width: 100%; min-width: 480px; font-size: .92em; }
.sv-t th, .sv-t td { text-align: left; padding: 6px 12px; vertical-align: middle; white-space: nowrap; }
.sv-t thead th { font-size: max(11px, .8em); font-weight: 600; opacity: .75; border-bottom: 1px solid rgb(var(--ml-text-rgb) / .16); }
.sv-t .sv-tg th { padding: 10px 12px 6px; font-size: .9em; background: rgb(var(--ml-text-rgb) / .05); }
.sv-t .sv-tg .sv-gh { font-size: 1em; }
.sv-tr { cursor: pointer; touch-action: manipulation; }
.sv-tr + .sv-tr td { border-top: 1px solid rgb(var(--ml-text-rgb) / .08); }
.sv-tr td { height: 44px; }
.sv-tr.st-stopped td { background: color-mix(in srgb, var(--sv-c) 10%, transparent); }
.sv-tr.st-unavailable td { opacity: .75; }
.sv-tn { display: flex; align-items: center; gap: 8px; min-width: 140px; }
.sv-t .sv-r { min-width: 52px; }
`;
