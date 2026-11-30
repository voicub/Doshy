// The stylesheet of doshy-media. Layout classes on `.mp`: full (with `wide` from 520 px), compact, mini. Motion only under [data-dc-anim='1'].

export const MEDIA_CSS = `
.mp { position: relative; display: flex; flex-direction: column; gap: 14px; min-width: 0; isolation: isolate; flex: 1 1 auto; }
.mp-bg { position: absolute; inset: calc(var(--dc-gap) * -1); z-index: -1; overflow: hidden; border-radius: inherit; background: var(--ph, none); }
.mp-bg img { position: absolute; inset: -16%; width: 132%; height: 132%; object-fit: cover; transform: scale(1.08); }
.mp-bg::after { content: ''; position: absolute; inset: 0; background: linear-gradient(180deg, rgb(var(--ml-bg1-rgb) / .38), rgb(var(--ml-bg1-rgb) / .78)); }
[data-dc-anim='1'] .mp-bg img { animation: mp-drift 40s ease-in-out infinite alternate; }
@keyframes mp-drift { to { transform: scale(1.22) translate(2%, -2%); } }
.mp-head { display: flex; align-items: center; gap: 8px; min-width: 0; font-size: .86em; }
.mp-player { flex: 1; min-width: 0; font-weight: 650; opacity: .85; letter-spacing: .02em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mp-group { display: inline-flex; align-items: center; gap: 4px; padding: 3px 9px 3px 7px; border-radius: 99px; background: rgb(var(--ml-text-rgb) / .12); font-size: .92em; font-weight: 600; }
.mp-group .mi { width: 16px; height: 16px; }
.mp-main { display: flex; flex-direction: column; align-items: center; gap: 16px; min-width: 0; }
.mp-art { --a: var(--dc-size, min(62vw, 224px)); width: var(--a); height: var(--a); max-width: 100%; flex: none; border-radius: calc(var(--dc-radius) * .7); overflow: hidden; position: relative; box-shadow: 0 18px 38px -14px rgb(0 0 0 / .65), 0 2px 8px rgb(0 0 0 / .3); background: rgb(var(--ml-text-rgb) / .08); }
.mp-art img, .mp-ph { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.mp-ph { display: flex; align-items: center; justify-content: center; color: rgb(255 255 255 / .86); }
.mp-ph .mi { width: 38%; height: 38%; opacity: .9; }
[data-dc-anim='1'] .mp.is-playing .mp-art { animation: mp-breathe 4.2s ease-in-out infinite; }
@keyframes mp-breathe { 50% { transform: scale(1.025); } }
.mp-body { display: flex; flex-direction: column; gap: 12px; width: 100%; min-width: 0; }
.mp-txt { display: flex; flex-direction: column; gap: 2px; min-width: 0; text-align: center; }
.mp-title { font-size: 1.32em; font-weight: 750; letter-spacing: -.01em; line-height: 1.2; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mp-artist { opacity: .88; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mp-album { font-size: .86em; opacity: .62; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mp-status { font-size: 1.1em; font-weight: 650; opacity: .8; }
.mp-prog { display: flex; flex-direction: column; gap: 0; }
.mp-times { display: flex; justify-content: space-between; font-size: .78em; opacity: .7; font-family: var(--ml-num-font, inherit); font-variant-numeric: tabular-nums; margin-top: -3px; }
.mp-ctl { display: flex; align-items: center; justify-content: center; gap: 6px; }
.mp-ctl .rb { width: 44px; height: 44px; }
.mp-ctl .rb.mp-play { width: 62px; height: 62px; background: var(--dc-accent); color: var(--ml-ink); box-shadow: 0 8px 22px -6px rgb(var(--ml-accent-rgb) / .7); }
.mp-ctl .rb.mp-play:hover { filter: brightness(1.1); }
.mp-ctl .mp-play .mi { width: var(--dc-size, 28px); height: var(--dc-size, 28px); }
.rb.mp-sm { width: 34px; height: 34px; }
.rb.on::after { content: ''; position: absolute; bottom: 4px; width: 4px; height: 4px; border-radius: 50%; background: currentColor; }
.rb { position: relative; }
.mp-vol { display: flex; align-items: center; gap: 4px; }
.mp-vol .sl { flex: 1; }
.mp-pct { min-width: 2.6em; text-align: right; font-size: .82em; opacity: .75; font-variant-numeric: tabular-nums; }
.mp-chips { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
.mp-chip { appearance: none; font: inherit; color: inherit; cursor: pointer; padding: 6px 13px; border-radius: 99px; border: 1px solid rgb(var(--ml-text-rgb) / .18); background: rgb(var(--ml-text-rgb) / .08); font-size: .88em; font-weight: 600; transition: background .2s, transform .12s; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mp-chip:hover { background: rgb(var(--ml-accent-rgb) / .22); }
.mp-chip:active { transform: scale(.95); }
.mp-chip:focus-visible { outline: 2px solid var(--dc-accent); outline-offset: 2px; }
.mp-chip.on { background: var(--dc-accent); color: var(--ml-ink); border-color: transparent; }
.mp-chips-label { align-self: center; font-size: .72em; letter-spacing: .08em; text-transform: uppercase; opacity: .55; width: 100%; text-align: center; margin-bottom: -4px; }
.mp.wide .mp-main { flex-direction: row; align-items: center; gap: 24px; }
.mp.wide .mp-art { --a: var(--dc-size, 188px); }
.mp.wide .mp-body { flex: 1; }
.mp.wide .mp-txt { text-align: left; }
.mp.wide .mp-ctl { justify-content: flex-start; }
.mp.wide .mp-chips { justify-content: flex-start; }
.mp.wide .mp-chips-label { text-align: left; }
.mp.compact { gap: 8px; }
.mp.compact .mp-row, .mp.mini .mp-row { display: flex; align-items: center; gap: 12px; min-width: 0; }
.mp.compact .mp-art { --a: var(--dc-size, 68px); border-radius: calc(var(--dc-radius) * .45); box-shadow: 0 8px 18px -8px rgb(0 0 0 / .6); }
.mp.compact .mp-txt, .mp.mini .mp-txt { flex: 1; text-align: left; }
.mp.compact .mp-title { font-size: 1.12em; }
.mp.compact .mp-ctl, .mp.mini .mp-ctl { gap: 2px; }
.mp.compact .mp-ctl .rb.mp-play { width: 46px; height: 46px; }
.mp.compact .mp-ctl .mp-play .mi { width: var(--dc-size, 22px); height: var(--dc-size, 22px); }
.mp.mini { gap: 0; }
.mp.mini .mp-art { --a: var(--dc-size, 42px); border-radius: calc(var(--dc-radius) * .35); box-shadow: none; }
.mp.mini .mp-title { font-size: 1em; font-weight: 700; }
.mp.mini .mp-artist { font-size: .84em; }
.mp.mini .mp-ctl .rb.mp-play { width: 40px; height: 40px; box-shadow: none; }
.mp.mini .mp-ctl .mp-play .mi { width: var(--dc-size, 20px); height: var(--dc-size, 20px); }
.mp-hair { position: absolute; left: calc(var(--dc-gap) * -1); right: calc(var(--dc-gap) * -1); bottom: calc(var(--dc-gap) * -1); height: 3px; background: rgb(var(--ml-text-rgb) / .14); }
.mp-hair i { display: block; height: 100%; width: calc(var(--v, 0) * 100%); background: var(--dc-accent); }
[data-dc-anim='1'] .mp-hair i { transition: width 1s linear; }
.mp.is-off .mp-art, .mp.is-off .mp-txt { opacity: .6; }
`;
