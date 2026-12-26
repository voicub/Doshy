// The look of the sliders (media-slider.runtime.ts) and the small buttons the media and cover cards share. A slider is `.sl` with `--v` (0..1, the value), optional `--th` (track
// thickness), `--hs` (handle size), `--fc` (fill colour), `--tc` (track colour), `--hc` (handle colour). Vertical sliders have `data-vertical="1"` and fill from the bottom.

export const SLIDER_CSS = `
.sl { --hs: 14px; position: relative; display: flex; align-items: center; height: 28px; margin-inline: calc(var(--hs) / 2); cursor: pointer; touch-action: pan-y; user-select: none; -webkit-tap-highlight-color: transparent; outline: none; }
.sl[data-vertical='1'] { flex-direction: column; justify-content: flex-end; height: 100%; width: 28px; margin: calc(var(--hs) / 2) 0; touch-action: pan-x; }
.sl[data-disabled='1'] { cursor: default; opacity: .6; }
.sl-track { position: absolute; left: 0; right: 0; height: var(--th, 5px); border-radius: 99px; background: var(--tc, rgb(var(--ml-text-rgb) / .2)); overflow: hidden; }
.sl[data-vertical='1'] .sl-track { top: 0; bottom: 0; left: auto; right: auto; width: var(--th, 5px); height: auto; align-self: center; }
.sl-fill { height: 100%; width: calc(var(--v, 0) * 100%); border-radius: inherit; background: var(--fc, var(--dc-accent)); }
.sl[data-vertical='1'] .sl-fill { position: absolute; bottom: 0; left: 0; width: 100%; height: calc(var(--v, 0) * 100%); }
.sl-handle { position: absolute; left: calc(var(--v, 0) * 100%); top: 50%; width: var(--hs); height: var(--hs); margin: calc(var(--hs) / -2) 0 0 calc(var(--hs) / -2); border-radius: 50%; background: var(--hc, #fff); box-shadow: 0 1px 6px rgb(0 0 0 / .45); transition: transform .15s; pointer-events: none; }
.sl[data-vertical='1'] .sl-handle { left: 50%; top: auto; bottom: calc(var(--v, 0) * 100%); margin: 0 0 calc(var(--hs) / -2) calc(var(--hs) / -2); }
.sl:hover .sl-handle, .sl:focus-visible .sl-handle, .sl.drag .sl-handle { transform: scale(1.25); }
.sl:focus-visible .sl-track { outline: 2px solid var(--dc-accent); outline-offset: 3px; }
.sl[data-disabled='1'] .sl-handle { display: none; }
[data-dc-anim='1'] .sl:not(.drag) .sl-fill { transition: width .3s ease; }
[data-dc-anim='1'] .sl[data-vertical='1']:not(.drag) .sl-fill { transition: height .3s ease; }
[data-dc-anim='1'] .sl:not(.drag) .sl-handle { transition: left .3s ease, transform .15s; }
[data-dc-anim='1'] .sl[data-vertical='1']:not(.drag) .sl-handle { transition: bottom .3s ease, transform .15s; }
[data-dc-anim='1'] .sl.tick:not(.drag) .sl-fill { transition: width 1s linear; }
[data-dc-anim='1'] .sl.tick:not(.drag) .sl-handle { transition: left 1s linear, transform .15s; }
.mi { width: var(--dc-size, 22px); height: var(--dc-size, 22px); flex: none; display: block; }
ha-icon.mi { --mdc-icon-size: var(--dc-size, 22px); }
.rb { appearance: none; border: 0; background: transparent; color: inherit; font: inherit; padding: 0; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 40px; border-radius: 50%; transition: background .2s, transform .12s, color .2s, opacity .2s; -webkit-tap-highlight-color: transparent; flex: none; }
.rb:hover { background: rgb(var(--ml-text-rgb) / .12); }
.rb:active { transform: scale(.9); }
.rb:focus-visible { outline: 2px solid var(--dc-accent); outline-offset: 2px; }
.rb[disabled] { opacity: .35; cursor: default; pointer-events: none; }
.rb.on { color: var(--dc-accent-text); }
/* touch: a round button or a slider under 44 px gets an invisible hit area that size (the base sheet skips .rb) */
@media (pointer: coarse) {
  .rb { position: relative; }
  .rb::before { content: ''; position: absolute; inset: min(0px, calc((100% - 44px) / 2)); }
  .sl::before { content: ''; position: absolute; inset: min(0px, calc((100% - 44px) / 2)) 0; }
  .sl[data-vertical='1']::before { inset: 0 min(0px, calc((100% - 44px) / 2)); }
}
`;
