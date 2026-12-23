// The stylesheet of the Scenes card. Per poster: --pa and --pb the gradient, --pg the glow. The carousel snaps and fades at the edges that have more to scroll to (--fl, --fr).

export const SCENES_CSS = `
.scenes { display: flex; flex-direction: column; gap: var(--dc-gap); }
.p { position: relative; isolation: isolate; overflow: hidden; color: #fff; text-align: left; border-radius: calc(var(--dc-radius) * .75); padding: 10px; display: flex; flex-direction: column; gap: 6px; min-width: 0;
  background: linear-gradient(145deg, var(--pa), var(--pb)); box-shadow: 0 10px 22px -14px var(--pg); transition: transform .2s, box-shadow .35s, filter .3s; outline-offset: 2px; }
.p:active { transform: scale(.97); }
.p.gone { filter: grayscale(.85) brightness(.7); }
.p::after { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: linear-gradient(125deg, rgb(255 255 255 / .26), transparent 46%); }
.p-img { position: absolute; inset: 0; z-index: -3; width: 100%; height: 100%; object-fit: cover; }
.p-shade { position: absolute; inset: 0; z-index: -2; pointer-events: none; background: linear-gradient(180deg, transparent 30%, rgb(0 0 0 / .42)); }
.p-ic { width: 34px; height: 34px; border-radius: 50%; flex: none; display: inline-flex; align-items: center; justify-content: center; background: rgb(255 255 255 / .22); box-shadow: inset 0 0 0 1px rgb(255 255 255 / .22); }
.p-ic .dc-icon { --dc-size: 20px; color: #fff; }
.p-text { display: flex; flex-direction: column; gap: 1px; min-width: 0; margin-top: auto; text-shadow: 0 1px 3px rgb(0 0 0 / .45); }
.p-name { font-weight: 700; font-size: .95em; line-height: 1.2; overflow: hidden; overflow-wrap: anywhere; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.p-last { font-size: .8em; opacity: .85; }
.p-badge { position: absolute; top: 8px; right: 8px; width: 20px; height: 20px; border-radius: 50%; background: #fff; color: var(--pb); display: none; align-items: center; justify-content: center; box-shadow: 0 2px 6px rgb(0 0 0 / .3); }
.p-badge .dc-icon { --dc-size: 14px; color: inherit; }
.p.on { box-shadow: 0 0 0 2px #fff, 0 0 26px -2px var(--pg); }
.p.on .p-badge { display: inline-flex; }
[data-dc-anim='1'] .p.on .p-badge { animation: p-pop 2.8s ease-in-out infinite; }
@keyframes p-pop { 50% { transform: scale(1.18); } }
.carousel { display: flex; gap: 10px; overflow-x: auto; scroll-snap-type: x mandatory; scroll-padding: 0 8px; padding: 6px 4px 12px; margin: -6px -4px -12px; scrollbar-width: none; overscroll-behavior-x: contain;
  -webkit-mask-image: linear-gradient(90deg, transparent 0, #000 var(--fl, 0px), #000 calc(100% - var(--fr, 0px)), transparent 100%); mask-image: linear-gradient(90deg, transparent 0, #000 var(--fl, 0px), #000 calc(100% - var(--fr, 0px)), transparent 100%); }
.carousel::-webkit-scrollbar { display: none; }
.carousel .p { flex: 0 0 var(--pw, 140px); height: var(--ph, 104px); scroll-snap-align: start; }
.pgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(max(84px, calc((100% - (var(--cols, 2) - 1) * 10px) / var(--cols, 2) - 1px)), 1fr)); gap: 10px; }
.pgrid .p { min-height: var(--ph, 92px); }
.plist { display: flex; flex-direction: column; gap: 8px; }
.plist .p { flex-direction: row; align-items: center; gap: 12px; min-height: 56px; padding: 8px 12px 8px 8px; color: inherit; background: rgb(var(--ml-text-rgb) / .06); box-shadow: inset 0 0 0 1px rgb(var(--ml-text-rgb) / .1); }
.plist .p::after, .plist .p-shade { display: none; }
.plist .p.on { box-shadow: inset 0 0 0 1.5px var(--pg), 0 0 18px -6px var(--pg); }
.plist .p-ic { width: 40px; height: 40px; border-radius: 12px; background: linear-gradient(145deg, var(--pa), var(--pb)); }
.plist .p-text { margin: 0; flex: 1; text-shadow: none; }
.plist .p-badge { position: static; display: none; flex: none; background: var(--pg); color: #fff; }
.plist .p.on .p-badge { display: inline-flex; }
.pchips { display: flex; flex-wrap: wrap; gap: 8px; }
.pchips .p { flex-direction: row; align-items: center; gap: 8px; padding: 5px 14px 5px 5px; border-radius: 999px; color: inherit; background: rgb(var(--ml-text-rgb) / .07); box-shadow: inset 0 0 0 1px rgb(var(--ml-text-rgb) / .12); }
.pchips .p::after, .pchips .p-shade, .pchips .p-img { display: none; }
.pchips .p-ic { width: 26px; height: 26px; background: linear-gradient(145deg, var(--pa), var(--pb)); }
.pchips .p-ic .dc-icon { --dc-size: 16px; }
.pchips .p-text { margin: 0; text-shadow: none; flex-direction: row; gap: 6px; align-items: baseline; }
.pchips .p-name { -webkit-line-clamp: 1; font-size: .85em; }
.pchips .p.on { box-shadow: inset 0 0 0 1.5px var(--pg), 0 0 14px -6px var(--pg); }
.pchips .p-badge { display: none !important; }
@media (pointer: coarse) { .pchips .p { min-height: 44px; } }
`;
