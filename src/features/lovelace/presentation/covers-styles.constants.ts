// The stylesheet of doshy-covers: the picture of a cover, its three layouts and the buttons. Motion only under [data-dc-anim='1'].

export const COVERS_CSS = `
.cv { display: flex; flex-direction: column; gap: 12px; min-width: 0; container-type: inline-size; }
.cv-items { display: grid; gap: 12px; }
.cv.cards .cv-items { grid-template-columns: repeat(auto-fill, minmax(132px, 1fr)); }
.cv.list .cv-items, .cv.compact .cv-items { grid-template-columns: 1fr; gap: 10px; }
.cv-item { display: flex; flex-direction: column; gap: 8px; min-width: 0; padding: 12px; border-radius: calc(var(--dc-radius) * .7); background: rgb(var(--ml-text-rgb) / .06); border: 1px solid rgb(var(--ml-text-rgb) / .1); }
.cv.list .cv-item, .cv.compact .cv-item { flex-direction: row; align-items: center; gap: 12px; padding: 10px 12px; }
.cv.compact .cv-item { padding: 6px 10px; gap: 10px; }
.cv-art { --cv-fabric: #ece5d3; position: relative; width: var(--dc-size, 100%); max-width: 100%; aspect-ratio: 1; margin: 0 auto; flex: none; border-radius: calc(var(--dc-radius) * .45); overflow: hidden; background: rgb(var(--ml-text-rgb) / .05); }
.cv.cards .cv-art { max-width: 190px; }
.cv.list .cv-art { width: var(--dc-size, 58px); margin: 0; }
.cv.compact .cv-art { width: var(--dc-size, 38px); margin: 0; border-radius: 8px; }
.cv-svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.cv-sky { fill: var(--cv-sky, url(#cv-sky)); }
.cv-sky.int { fill: var(--cv-sky, url(#cv-int)); }
.cv-frame { fill: none; stroke: var(--cv-frame, rgb(var(--ml-text-rgb) / .55)); stroke-width: var(--cv-frame-w, 2.4); }
.cv-layer { fill-opacity: var(--cv-fill, 1); }
.cv-layer .slat, .cv-layer .shutter, .cv-layer .fabric, .cv-layer .section, .cv-layer .gate, .cv-layer .stripea { fill: var(--cv-fabric); }
.cv-layer .stripeb { fill: #f7f2e8; }
.cv-layer .rail, .cv-layer .tube, .cv-layer .post { fill: color-mix(in srgb, var(--cv-fabric) 55%, #000); }
.cv-layer .grip { fill: rgb(0 0 0 / .35); }
.cv-layer .fold { stroke: rgb(0 0 0 / .2); stroke-width: .8; }
.cv-layer .bar { stroke: rgb(0 0 0 / .35); stroke-width: 1.2; }
.cv-layer .slat, .cv-layer .section { filter: drop-shadow(0 .8px 0 rgb(0 0 0 / .25)); }
.cv-hit { position: absolute; left: 10%; top: 10%; width: 80%; height: 80%; touch-action: pan-y; cursor: grab; outline: none; border-radius: 3px; }
.cv-hit[data-vertical='0'] { cursor: ew-resize; touch-action: pan-y; }
.cv-hit[data-vertical='1'] { cursor: ns-resize; touch-action: pan-x; }
.cv-hit[data-disabled='1'] { cursor: default; touch-action: auto; }
.cv-hit:focus-visible { outline: 2px solid var(--dc-accent); outline-offset: 2px; }
.cv-art:has(.cv-hit:not([data-disabled='1']):hover) { box-shadow: 0 0 0 2px rgb(var(--ml-accent-rgb) / .5); }
.cv-art.drag { box-shadow: 0 0 0 2px var(--dc-accent); }
.cv-art.moving::after { content: ''; position: absolute; left: 10%; top: 10%; width: 80%; height: 80%; pointer-events: none; background: linear-gradient(180deg, transparent 35%, rgb(255 255 255 / .38) 50%, transparent 65%) 0 0 / 100% 300%; mix-blend-mode: overlay; opacity: .85; }
[data-dc-anim='1'] .cv-art.opening::after { animation: cv-up 1.5s linear infinite; }
[data-dc-anim='1'] .cv-art.closing::after { animation: cv-down 1.5s linear infinite; }
@keyframes cv-down { from { background-position: 0 100%; } to { background-position: 0 0; } }
@keyframes cv-up { from { background-position: 0 0; } to { background-position: 0 100%; } }
.cv-layer { transition: none; }
.cv-meta { display: flex; flex-direction: column; gap: 1px; min-width: 0; text-align: center; }
.cv.list .cv-meta, .cv.compact .cv-meta { text-align: left; flex: 1; }
.cv-name { font-weight: 650; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 3px 0; margin: -3px 0; }
.cv-state { font-size: .84em; opacity: .75; font-variant-numeric: tabular-nums; }
.cv.compact .cv-meta { flex: 1.3; min-width: 84px; }
.cv.compact .cv-state { font-size: .78em; }
.cv-btns { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px; }
.cv-btns .rb { width: 40px; height: 40px; background: rgb(var(--ml-text-rgb) / .08); }
.cv-btns .rb:hover { background: rgb(var(--ml-accent-rgb) / .25); }
.cv-btns .rb.on { background: var(--dc-accent); color: var(--ml-ink); }
.cv-btns .rb.on::after { display: none; }
.cv.compact .cv-btns .rb { width: 32px; height: 32px; }
.cv.list .cv-btns, .cv.compact .cv-btns { flex-wrap: nowrap; flex: none; }
.cv-slide { flex: 1; min-width: 56px; }
.cv-slide-row { display: flex; align-items: center; gap: 10px; min-width: 0; }
.cv-col { display: flex; flex-direction: column; gap: 4px; flex: 1; min-width: 0; }
.cv-tilt { display: flex; align-items: center; gap: 6px; font-size: .78em; opacity: .85; }
.cv-tilt .sl { flex: 1; --th: 4px; --hs: 12px; height: 22px; }
.cv-group { display: flex; align-items: center; gap: 8px; padding: 6px 4px 0; font-size: .86em; }
.cv-group-txt { flex: 1; min-width: 0; font-weight: 650; opacity: .85; overflow-wrap: anywhere; }
.cv-group .rb { width: 40px; height: 40px; background: rgb(var(--ml-text-rgb) / .08); }
.cv-group .rb:hover { background: rgb(var(--ml-accent-rgb) / .25); }
@container (max-width: 330px) {
  .cv-btns .rb { width: 34px; height: 34px; }
  .cv.compact .cv-meta { min-width: 64px; }
  .cv.compact .cv-slide { min-width: 40px; }
  .cv.list .cv-item { flex-wrap: wrap; }
  .cv.list .cv-col { flex: 1 1 120px; }
  .cv.list .cv-btns { flex: 1 1 100%; justify-content: center; }
}
@container (max-width: 200px) {
  .cv-btns .rb, .cv-group .rb { width: 34px; height: 34px; }
  .cv-group { flex-wrap: wrap; justify-content: center; }
  .cv-group-txt { flex-basis: 100%; text-align: center; }
  .cv-name { white-space: normal; overflow-wrap: anywhere; }
  .cv.compact .cv-item { flex-wrap: wrap; }
  .cv.compact .cv-meta { flex: 1 1 60px; min-width: 0; }
  .cv.compact .cv-slide { flex: 1 1 100%; }
  .cv.compact .cv-btns { flex: 1 1 100%; justify-content: center; }
}
`;
