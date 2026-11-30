// CSS of the treemap card. Cells fade in one after the other and glide on changes only at the full tier.

export const TREEMAP_CSS = `
.tm-map { position: relative; width: 100%; }
.tm-cell { position: absolute; border-radius: var(--tm-r, 10px); background: var(--tm-bg, var(--c)); color: #fff; overflow: hidden; cursor: pointer; text-shadow: 0 1px 2px rgb(0 0 0 / .35); }
.tm-cell::before { content: ''; position: absolute; inset: 0; background: linear-gradient(160deg, rgb(255 255 255 / .16), rgb(0 0 0 / .22)); pointer-events: none; }
.tm-cell:hover { filter: brightness(1.12); z-index: 2; }
.tm-cell:focus-visible { outline: 2px solid var(--ml-text); outline-offset: -2px; }
.tm-in { position: relative; display: flex; flex-direction: column; gap: 1px; height: 100%; padding: 7px 9px; min-width: 0; }
.tm-top { display: flex; align-items: center; gap: 6px; min-width: 0; }
.tm-top .dc-icon { --dc-size: 16px; color: #fff; }
.tm-name { font-weight: 700; min-width: 0; }
.tm-val { font-weight: 650; opacity: .92; font-variant-numeric: tabular-nums; }
.tm-pct { font-weight: 600; opacity: .75; font-variant-numeric: tabular-nums; }
.tm-frame { position: absolute; border-radius: calc(var(--tm-r, 10px) + 3px); background: rgb(var(--ml-text-rgb) / .06); border: 1px solid rgb(var(--ml-text-rgb) / .16); }
.tm-gl { position: absolute; padding: 3px 9px; font-size: .78em; font-weight: 700; letter-spacing: .02em; opacity: .85; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
[data-dc-anim='1'] .tm-cell { transition: left .6s cubic-bezier(.2,.8,.2,1), top .6s cubic-bezier(.2,.8,.2,1), width .6s cubic-bezier(.2,.8,.2,1), height .6s cubic-bezier(.2,.8,.2,1), filter .2s; animation: tm-in .6s calc(var(--i, 0) * 45ms) cubic-bezier(.2,.9,.3,1) backwards; }
@keyframes tm-in { from { opacity: 0; transform: scale(.85); } }
`;
