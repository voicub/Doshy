// The stylesheet every Doshy card carries inside its shadow root. Variables: the Look's `--ml-*` (look.adapter) plus `--doshy-*` hooks for themes and card_mod users:
//   --doshy-accent, --doshy-accent2, --doshy-text, --doshy-radius, --doshy-gap, --doshy-surface (override the Look from outside).
// Parts (::part): card, head, title, icon, tile, value, label, chip, button. Skins for glass, neon and the others are ported from the mobile dashboards' card styles (the
// same maths as the contrast checks: surface = page colour under a white veil of `--ml-card-a`).

export const BASE_CSS = `
:host { display: block; position: relative; contain: layout style; height: 100%; -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
:host([hidden]) { display: none; }
* { box-sizing: border-box; }
ha-card.dc {
  --dc-accent: var(--doshy-accent, var(--ml-accent));
  --dc-accent2: var(--doshy-accent2, var(--ml-accent2));
  --dc-accent-text: var(--doshy-accent, var(--ml-accent-text, var(--ml-accent)));
  --dc-text: var(--doshy-text, var(--ml-text));
  --dc-radius: var(--doshy-radius, var(--ml-radius, 16px));
  --dc-gap: var(--doshy-gap, 12px);
  --dc-sh: var(--ml-card-shadow, 0.4);
  position: relative; display: block; overflow: hidden; isolation: isolate; height: 100%;
  color: var(--dc-text); font-family: var(--ml-font, inherit); font-weight: var(--ml-weight, 500);
  font-size: calc(var(--ml-font-size, 14px) * var(--ml-type-scale, 1)); line-height: 1.35;
  border-radius: var(--dc-radius); border: var(--ml-card-border, 1px) solid transparent;
  background:
    linear-gradient(rgb(var(--ml-veil-rgb, 255 255 255) / var(--ml-card-a, 0.1)), rgb(var(--ml-veil-rgb, 255 255 255) / var(--ml-card-a, 0.1))),
    linear-gradient(var(--ml-bg-angle, 160deg), var(--ml-bg1), var(--ml-bg2) 55%, var(--ml-bg3));
  transition: box-shadow .3s, border-color .3s;
}
/* the card paints its own surface over Home Assistant's ha-card: that one is made invisible, except in the \`ha\` look, which reads Home Assistant's own variables */
ha-card.dc:not([data-ml-card='ha']) { --ha-card-background: transparent; --ha-card-border-width: 0px; --ha-card-box-shadow: none; }
ha-card.dc > .dc-body { position: relative; z-index: 1; padding: var(--dc-gap); height: 100%; display: flex; flex-direction: column; gap: var(--dc-gap); min-height: inherit; }
/* a panel view shows one card over the whole screen: keep its last line clear of the iPhone home bar */
ha-card.dc[data-panel] > .dc-body { padding-bottom: max(var(--dc-gap), env(safe-area-inset-bottom, 0px)); }
ha-card.dc::before, ha-card.dc::after { content: ''; position: absolute; inset: 0; z-index: 0; border-radius: inherit; pointer-events: none; }
/* background kinds: the preset's page background, simplified to what one card needs */
ha-card.dc::before { opacity: var(--ml-bg-intensity, .6); }
ha-card.dc[data-ml-bg='aurora']::before, ha-card.dc[data-ml-bg='mesh']::before {
  background:
    radial-gradient(60% 70% at 15% 10%, rgb(var(--ml-accent-rgb) / .45), transparent 70%),
    radial-gradient(55% 60% at 90% 20%, rgb(var(--ml-accent2-rgb) / .38), transparent 70%),
    radial-gradient(70% 60% at 50% 110%, rgb(var(--ml-accent-rgb) / .25), transparent 70%);
  background-size: 140% 140%; background-position: 0% 0%;
}
ha-card.dc[data-ml-bg='grid']::before {
  background: linear-gradient(rgb(var(--ml-accent-rgb) / .22) 1px, transparent 1px) 0 0 / 28px 28px, linear-gradient(90deg, rgb(var(--ml-accent-rgb) / .22) 1px, transparent 1px) 0 0 / 28px 28px;
  -webkit-mask: linear-gradient(#000, transparent); mask: linear-gradient(#000, transparent);
}
ha-card.dc[data-ml-bg='stars']::before {
  background: radial-gradient(1.2px 1.2px at 20% 30%, #fff, transparent), radial-gradient(1px 1px at 70% 20%, #fff, transparent), radial-gradient(1.4px 1.4px at 45% 75%, #fff, transparent), radial-gradient(1px 1px at 85% 65%, #fff, transparent), radial-gradient(1px 1px at 10% 80%, #fff, transparent);
}
ha-card.dc[data-ml-bg='gradient']::before { background: linear-gradient(var(--ml-bg-angle), rgb(var(--ml-accent-rgb) / .25), rgb(var(--ml-accent2-rgb) / .25)); }
ha-card.dc[data-ml-bg='noise']::before, ha-card.dc[data-ml-bg='solid']::before { background: none; }
ha-card.dc[data-dc-anim='1'][data-ml-still='0'][data-ml-bg='aurora']::before, ha-card.dc[data-dc-anim='1'][data-ml-still='0'][data-ml-bg='mesh']::before { animation: dc-drift calc(var(--ml-bg-dur, 40s) * 1.2) ease-in-out infinite alternate; }
@keyframes dc-drift { to { background-position: 100% 100%; } }
/* grain and scanlines */
ha-card.dc::after { background: none; mix-blend-mode: overlay; opacity: calc(var(--ml-grain, 0) * 1.4); }
ha-card.dc[data-ml-scanlines='1']::after { background: repeating-linear-gradient(0deg, rgb(0 0 0 / .18) 0 1px, transparent 1px 3px); opacity: .55; mix-blend-mode: normal; }
/* card skins */
/* \`ha\`: Follow Home Assistant. Surface, border, radius, shadow and font are the theme's own variables (see lovelace-ha-look.utils.ts); no gradient, no glow, no veil */
ha-card.dc[data-ml-card='ha'] { background: var(--dc-surface); border: var(--dc-border-w) solid var(--dc-border-c); box-shadow: var(--dc-shadow); }
ha-card.dc[data-ml-card='ha'] .dc-title { font-weight: 500; }
ha-card.dc[data-ml-card='ha'] :is(.dc-sub, .dc-label) { color: var(--dc-text2); opacity: 1; }
/* the auras, glows and posters of the other looks are quiet here */
ha-card.dc[data-ml-card='ha'] :is(.mood, .h-bg) { opacity: .3; }
ha-card.dc[data-ml-card='ha'] .li.on .orb-halo { opacity: .5; }
ha-card.dc[data-ml-card='ha'] .p:not(.gone) { filter: saturate(.72); }
/* text that sat at a low opacity or on a bright fill reads here (WCAG 4.5:1): units and captions a little stronger, filled treemap cells a little deeper under their white text */
ha-card.dc[data-ml-card='ha'] :is(.st-unit, .c-greeting) { opacity: 1; }
ha-card.dc[data-ml-card='ha'] :is(.st-delta, .es-chip.good, .es-chip.bad) { color: color-mix(in srgb, var(--tc, currentColor) 70%, var(--ml-text)); }
ha-card.dc[data-ml-card='ha'] .es-chip.good { --tc: var(--dc-ok); }
ha-card.dc[data-ml-card='ha'] .es-chip.bad { --tc: var(--dc-bad); }
ha-card.dc[data-ml-card='ha'] :is(.d-status, .hm .d-status) { color: color-mix(in srgb, var(--tone) 55%, var(--ml-text)); }
ha-card.dc[data-ml-card='ha'] .pn-num { color: color-mix(in srgb, var(--pn-c) 62%, var(--ml-text)); }
ha-card.dc[data-ml-card='ha'] .wx-pr { opacity: 1; color: var(--pc, var(--dc-cool, #3d93e6)); }
ha-card.dc[data-ml-card='ha'] .wx-cell.now .wx-dl { opacity: 1; }
ha-card.dc[data-ml-card='ha'] .tm-cell { background: var(--tm-bg, color-mix(in srgb, var(--c) 60%, #000)); }
ha-card.dc[data-ml-card='ha'][data-ml-scheme='light'] .tm-cell { background: var(--tm-bg, color-mix(in srgb, var(--c) 84%, #000)); }
ha-card.dc[data-ml-card='ha'] .es-ax.future { opacity: .6; }
ha-card.dc[data-ml-card='ha'] .fp-label { background: rgb(var(--ml-bg1-rgb) / .85); }
ha-card.dc[data-ml-card='glass'] { border-color: rgb(255 255 255 / .16); box-shadow: inset 0 1px 0 rgb(255 255 255 / .26), 0 22px 38px -24px rgb(0 0 0 / calc(.75 * var(--dc-sh))), 0 2px 6px -2px rgb(0 0 0 / calc(.3 * var(--dc-sh))); }
ha-card.dc[data-ml-scheme='light'][data-ml-card='glass'] { border-color: rgb(255 255 255 / .7); box-shadow: inset 0 1px 0 rgb(255 255 255 / .9), 0 18px 34px -22px rgb(24 33 43 / calc(.4 * var(--dc-sh))); }
ha-card.dc[data-dc-anim='1'][data-ml-card='glass'], ha-card.dc[data-dc-anim='1'][data-ml-card='holo'] { -webkit-backdrop-filter: blur(var(--ml-card-blur)) saturate(165%); backdrop-filter: blur(var(--ml-card-blur)) saturate(165%); }
ha-card.dc[data-ml-card='solid'] { border-color: rgb(var(--ml-text-rgb) / .12); box-shadow: 0 12px 26px -18px rgb(0 0 0 / calc(.7 * var(--dc-sh))); }
ha-card.dc[data-ml-card='outline'] { border-color: rgb(var(--ml-text-rgb) / .3); }
ha-card.dc[data-ml-card='neon'] { border-color: rgb(var(--ml-accent-rgb) / .55); box-shadow: inset 0 0 28px rgb(var(--ml-accent-rgb) / calc(.1 * var(--ml-glow, 0))), 0 0 calc(26px * var(--ml-glow, 0)) -4px rgb(var(--ml-accent-rgb) / calc(.55 * var(--ml-glow, 0))), 0 16px 30px -22px rgb(0 0 0 / calc(.8 * var(--dc-sh))); }
ha-card.dc[data-ml-card='neumorph'] { border-color: transparent; box-shadow: 9px 9px 20px rgb(0 0 0 / calc(.4 * var(--dc-sh))), -7px -7px 16px rgb(255 255 255 / calc(.07 * var(--dc-sh))); }
ha-card.dc[data-ml-scheme='light'][data-ml-card='neumorph'] { box-shadow: 9px 9px 20px rgb(24 33 43 / calc(.16 * var(--dc-sh))), -8px -8px 18px rgb(255 255 255 / calc(.9 * var(--dc-sh))); }
ha-card.dc[data-ml-card='brutal'] { border-color: var(--ml-text); box-shadow: calc(6px * var(--dc-sh) + 2px) calc(6px * var(--dc-sh) + 2px) 0 var(--ml-accent); }
ha-card.dc[data-ml-card='paper'] { border-color: rgb(var(--ml-text-rgb) / .16); box-shadow: 0 1px 0 rgb(255 255 255 / .6) inset, 0 14px 26px -18px rgb(24 33 43 / calc(.45 * var(--dc-sh))); }
ha-card.dc[data-ml-card='holo'] { border-color: rgb(255 255 255 / .2); box-shadow: inset 0 1px 0 rgb(255 255 255 / .22), 0 20px 36px -24px rgb(0 0 0 / calc(.7 * var(--dc-sh))); background-image: linear-gradient(115deg, rgb(255 110 220 / .14), rgb(120 150 255 / .12) 28%, rgb(90 240 255 / .12) 50%, rgb(140 255 160 / .1) 72%, rgb(255 230 120 / .12)), linear-gradient(var(--ml-bg-angle), var(--ml-bg1), var(--ml-bg2) 55%, var(--ml-bg3)); }
ha-card.dc[data-ml-corners='cut'] { border-radius: 0; clip-path: polygon(var(--ml-cut, 12px) 0, 100% 0, 100% calc(100% - var(--ml-cut, 12px)), calc(100% - var(--ml-cut, 12px)) 100%, 0 100%, 0 var(--ml-cut, 12px)); }
ha-card.dc[data-ml-corners='squircle'] { corner-shape: squircle; }
/* building blocks */
.dc-head { display: flex; align-items: center; gap: 10px; min-width: 0; }
.dc-title { font-weight: 650; font-size: 1.05em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; letter-spacing: .01em; }
.dc-sub { opacity: .78; font-size: .86em; }
.dc-icon { --dc-size: calc(24px * var(--ml-icon-size, 1)); width: var(--dc-size); height: var(--dc-size); flex: none; display: inline-flex; align-items: center; justify-content: center; color: var(--dc-accent); --mdc-icon-size: var(--dc-size); }
.dc-icon ha-icon, .dc-icon ha-state-icon { --mdc-icon-size: var(--dc-size); width: var(--dc-size); height: var(--dc-size); display: flex; }
.dc-icon img { width: 100%; height: 100%; object-fit: cover; border-radius: 50%; }
.dc-tile { background: rgb(var(--ml-text-rgb) / .06); border: 1px solid rgb(var(--ml-text-rgb) / .12); border-radius: calc(var(--dc-radius) * .7); padding: 10px; min-width: 0; }
.dc-chip { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px; background: rgb(var(--ml-text-rgb) / .08); border: 1px solid rgb(var(--ml-text-rgb) / .14); font-size: .85em; white-space: nowrap; }
.dc-value { font-family: var(--ml-num-font, inherit); font-variant-numeric: var(--ml-num-variant, tabular-nums); font-weight: 700; letter-spacing: -.01em; }
.dc-label { font-size: .8em; opacity: .75; text-transform: none; }
.dc-btn { appearance: none; border: 1px solid rgb(var(--ml-text-rgb) / .18); background: rgb(var(--ml-text-rgb) / .08); color: inherit; font: inherit; border-radius: calc(var(--dc-radius) * .6); padding: 8px 12px; cursor: pointer; transition: transform .12s, background .2s; }
.dc-btn:hover { background: rgb(var(--ml-accent-rgb) / .2); }
.dc-btn:active { transform: scale(.96); }
.dc-btn[aria-pressed='true'], .dc-btn.on { background: var(--dc-accent); color: var(--ml-ink); border-color: transparent; }
.dc-btn:focus-visible, [data-act]:focus-visible { outline: 2px solid var(--dc-accent); outline-offset: 2px; }
/* touch (WKWebView, the iOS app, included): a tap acts at once (no 300 ms wait, no double tap zoom), a long press on a tile or a button shows no callout and selects no text, and
   the grey tap flash is off. A drag handle (data-drag) takes both axes; the cards' own handles that drag one axis say so (pan-x or pan-y) and the page scrolls on the other. */
[data-act], button, [role='button'], label, summary { cursor: pointer; -webkit-tap-highlight-color: transparent; touch-action: manipulation; -webkit-touch-callout: none; -webkit-user-select: none; user-select: none; }
[data-drag] { touch-action: none; }
/* a finger needs about 44 px: a button smaller than that gets an invisible hit area that size, on touch screens only (:where keeps this at zero specificity) */
@media (pointer: coarse) {
  :where(button:not(.rb)) { position: relative; }
  :where(button:not(.rb))::before { content: ''; position: absolute; inset: min(0px, calc((100% - 44px) / 2)); }
}
.dc-note { padding: 14px; border-radius: 12px; background: rgb(var(--ml-text-rgb) / .08); font-size: .9em; }
.dc-empty { display: flex; align-items: center; justify-content: center; text-align: center; opacity: .7; padding: 18px; min-height: 80px; }
.dc-row { display: flex; align-items: center; gap: 10px; min-width: 0; }
.dc-grow { flex: 1; min-width: 0; }
.dc-ellipsis { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* tooltip: any [data-tip] element */
.dc-tip { position: absolute; z-index: 6; pointer-events: none; max-width: 70%; padding: 6px 10px; border-radius: 10px; font-size: .82em; line-height: 1.35; background: rgb(var(--ml-bg1-rgb) / .94); color: var(--dc-text); border: 1px solid rgb(var(--ml-text-rgb) / .2); box-shadow: 0 8px 24px rgb(0 0 0 / .35); white-space: pre-line; }
.dc-tip[hidden] { display: none; }
.dc-tip-title { font-weight: 700; }
svg { display: block; overflow: visible; }
svg text { fill: currentColor; font-family: inherit; }
/* element animations: only at the full tier (Eco and reduced motion draw still) */
[data-dc-anim='1'] .anim-pulse { animation: dc-pulse calc(1.6s * var(--dc-speed, 1)) ease-in-out infinite; }
[data-dc-anim='1'] .anim-breathe { animation: dc-breathe calc(3.2s * var(--dc-speed, 1)) ease-in-out infinite; }
[data-dc-anim='1'] .anim-spin { animation: dc-spin calc(2.4s * var(--dc-speed, 1)) linear infinite; }
[data-dc-anim='1'] .anim-bloom { animation: dc-bloom calc(2.4s * var(--dc-speed, 1)) ease-out infinite; }
@keyframes dc-pulse { 50% { transform: scale(1.14); } }
@keyframes dc-breathe { 50% { opacity: .45; } }
@keyframes dc-spin { to { transform: rotate(360deg); } }
@keyframes dc-bloom { 0% { filter: drop-shadow(0 0 0 var(--dc-accent)); } 50% { filter: drop-shadow(0 0 10px var(--dc-accent)); } 100% { filter: drop-shadow(0 0 0 var(--dc-accent)); } }
@media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }
`;
