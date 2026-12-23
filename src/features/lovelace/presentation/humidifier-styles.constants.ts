import { DIAL_CSS } from '@/features/lovelace/presentation/lovelace-home-dial.constants';

// The stylesheet of the humidifier card: its layouts on top of the shared ring dial. --tone is the colour of what the device is doing (teal while drying, the card accent otherwise);
// --cc is the dot colour of a comfort word. Nothing here moves except the aura, and only at the full tier. A control is 40 px or more, and the kit gives a button an invisible 44 px
// hit area on touch screens; a chip or tile that is a `role=button` span gets the same below.

export const HUMIDIFIER_CSS = `
.hm, .hm-stat { container-type: inline-size; }
.hm { display: flex; flex-direction: column; gap: var(--dc-gap); min-height: 0; overflow-y: auto; overscroll-behavior-x: contain; padding-bottom: 8px; margin-bottom: -8px; scrollbar-width: none; }
.hm::-webkit-scrollbar { display: none; }
.hm-x { display: flex; flex-direction: column; gap: var(--dc-gap); min-width: 0; }
.hm-x:empty { display: none; }
.hm-grid { display: flex; flex-direction: column; gap: var(--dc-gap); }
@container (min-width: 520px) { .hm-grid { display: grid; grid-template-columns: minmax(0, var(--dial-max, 260px)) minmax(0, 1fr); column-gap: calc(var(--dc-gap) * 2); align-items: center; } .hm-grid .dial { width: 100%; } .hm-x .hm-actions, .hm-x .hm-chips { justify-content: flex-start; } }
${DIAL_CSS}
.d-band { fill: none; stroke: var(--dc-c, #46c28a); stroke-width: 3; stroke-linecap: round; opacity: .9; }
@container (max-width: 190px) { .d-band { display: none; } }
.hm .d-status { color: color-mix(in srgb, var(--tone) 62%, var(--dc-text)); }
.hm-pct { font-size: max(11px, .45em); font-weight: 600; opacity: .7; margin-left: 2px; letter-spacing: 0; }
.hm-actions, .hm-chips { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px; }
.hm-power { appearance: none; display: inline-flex; align-items: center; gap: 6px; min-height: 40px; padding: 0 14px 0 10px; border-radius: 999px; border: 1px solid rgb(var(--ml-text-rgb) / .2); background: rgb(var(--ml-text-rgb) / .08); color: inherit; font: inherit; font-weight: 650; cursor: pointer; transition: background .25s, border-color .25s, transform .12s; }
.hm-power .dc-icon { --dc-size: 20px; color: inherit; }
.hm-power[aria-pressed='true'] { background: color-mix(in srgb, var(--tone, var(--dc-accent)) 30%, transparent); border-color: color-mix(in srgb, var(--tone, var(--dc-accent)) 72%, transparent); }
.hm-power:active:not(:disabled) { transform: scale(.96); }
.hm-power:disabled, .hm-chip:disabled, .hm-sbtn:disabled { opacity: .4; cursor: default; }
.hm-power:focus-visible, .hm-chip:focus-visible, .hm-sbtn:focus-visible { outline: 2px solid var(--dc-accent); outline-offset: 2px; }
.hm-comfort { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px; font-size: .85em; white-space: nowrap; background: color-mix(in srgb, var(--cc) 16%, transparent); border: 1px solid color-mix(in srgb, var(--cc) 48%, transparent); }
.hm-dot { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--cc); }
.hm-chip { appearance: none; display: inline-flex; align-items: center; gap: 6px; min-height: 32px; max-width: 100%; padding: 4px 12px; border-radius: 999px; border: 1px solid rgb(var(--ml-text-rgb) / .14); background: rgb(var(--ml-text-rgb) / .07); color: inherit; font: inherit; font-size: .85em; cursor: pointer; transition: background .25s, border-color .25s; }
.hm-chip .dc-icon { --dc-size: 16px; }
.hm-chip b { font-weight: 700; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.hm-chip .hm-l { opacity: .72; }
@container (max-width: 270px) { .hm-chip .hm-l { display: none; } .hm-chip { padding: 4px 10px; } }
.hm-chip[aria-pressed='true'] { background: color-mix(in srgb, var(--dc-accent) 26%, transparent); border-color: color-mix(in srgb, var(--dc-accent) 65%, transparent); }
.hm-comp[aria-pressed='true'] { background: rgb(var(--ml-text-rgb) / .07); border-color: rgb(var(--ml-text-rgb) / .14); }
.hm-comp.warn, .hm-tile.warn { background: color-mix(in srgb, #e3a23c 20%, transparent); border-color: color-mix(in srgb, #e3a23c 65%, transparent); }
.hm-comp.dim, .hm-tile.dim { opacity: .72; }
@media (pointer: coarse) {
  .hm-chip[role='button'], .hm-tile[role='button'], .dc-head[role='button'] { position: relative; }
  .hm-chip[role='button']::before { content: ''; position: absolute; inset: min(0px, calc((100% - 44px) / 2)); }
}
.hm-compact { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 10px; min-width: 0; }
.hm-ctext { flex: 1 1 96px; min-width: 0; }
.hm-line { font-size: .85em; opacity: .8; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-variant-numeric: tabular-nums; }
.hm-steps { display: flex; gap: 6px; margin-left: auto; }
.hm-sbtn { appearance: none; width: 40px; height: 40px; border-radius: 50%; border: 1px solid rgb(var(--ml-text-rgb) / .2); background: rgb(var(--ml-text-rgb) / .09); color: inherit; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; transition: transform .12s, background .2s; touch-action: manipulation; user-select: none; --mdc-icon-size: 18px; }
.hm-sbtn:hover:not(:disabled) { background: color-mix(in srgb, var(--tone, var(--dc-accent)) 28%, transparent); }
.hm-sbtn:active:not(:disabled) { transform: scale(.92); }
.hm-compact .hm-power { width: 40px; padding: 0; justify-content: center; }
.hm-compact .hm-power span:last-child { display: none; }
.hm-stat { display: flex; flex-direction: column; gap: var(--dc-gap); }
.hm-top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 10px; }
.hm-top .dc-head { flex: 1 1 120px; min-width: 0; }
.hm-big { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 10px; }
.hm-num { font-size: clamp(40px, 18cqw, 76px); line-height: 1; letter-spacing: -.02em; }
.hm-big .hm-pct { font-size: clamp(18px, 7cqw, 30px); margin-left: -6px; }
.hm-big .hm-comfort { align-self: center; }
.hm-stat .hm-line { opacity: .85; white-space: normal; }
@container (max-width: 270px) { .hm-top .hm-power { width: 40px; padding: 0; justify-content: center; } .hm-top .hm-power span:last-child { display: none; } }
.hm-bar { position: relative; height: 10px; margin: 6px 0; border-radius: 99px; background: rgb(var(--ml-text-rgb) / .12); }
.hm-band { position: absolute; top: 0; bottom: 0; border-radius: 99px; background: color-mix(in srgb, #46c28a 40%, transparent); }
.hm-tick { position: absolute; top: -5px; bottom: -5px; width: 3px; margin-left: -1.5px; border-radius: 2px; background: var(--tone); }
.hm-now { position: absolute; top: 50%; width: 14px; height: 14px; margin: -7px 0 0 -7px; border-radius: 50%; background: #fff; border: 3px solid var(--tone); box-shadow: 0 1px 4px rgb(0 0 0 / .4); }
.hm-trend { height: 48px; }
.hm-tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(118px, 1fr)); gap: 8px; }
.hm-tile { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; min-width: 0; padding: 10px; border-radius: calc(var(--dc-radius) * .7); border: 1px solid rgb(var(--ml-text-rgb) / .12); background: rgb(var(--ml-text-rgb) / .06); }
.hm-tile .hm-l { font-size: .8em; opacity: .72; }
.hm-v { font-family: var(--ml-num-font, inherit); font-size: 1.3em; font-weight: 700; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.hm-wide { grid-column: 1 / -1; }
.hm-tgt { display: flex; align-items: center; justify-content: space-between; width: 100%; gap: 6px; }
.hm-tgt .hm-v { white-space: nowrap; }
.hm-tgt .hm-sbtn { width: 36px; height: 36px; }
`;
