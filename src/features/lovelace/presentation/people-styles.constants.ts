// The stylesheet of doshy-people: avatars with a status ring in a row, grid, list or stack. Motion only under [data-dc-anim='1'].

export const PEOPLE_CSS = `
.pp { display: flex; flex-direction: column; gap: 12px; min-width: 0; container-type: inline-size; }
.pp-items { display: flex; gap: 18px; overflow-x: auto; overscroll-behavior-x: contain; padding: 8px 6px 4px; scrollbar-width: none; align-items: flex-start; }
.pp-items::-webkit-scrollbar { display: none; }
.pp.row .pp-item:first-child { margin-left: auto; }
.pp.row .pp-item:last-child { margin-right: auto; }
.pp-item { display: flex; flex-direction: column; align-items: center; gap: 8px; min-width: 0; flex: none; width: calc(var(--av) + 22px); text-align: center; }
.pp-av { position: relative; width: var(--dc-size, var(--av)); height: var(--dc-size, var(--av)); flex: none; cursor: pointer; border-radius: 50%; }
.pp-item { --av: var(--pp-size, 64px); }
.pp-ringsvg { position: absolute; left: -7px; top: -7px; width: calc(100% + 14px); height: calc(100% + 14px); pointer-events: none; overflow: visible; }
.pp-ring { fill: none; stroke: var(--dc-c, currentColor); stroke-width: 4; stroke-linecap: round; transition: stroke .4s; }
.pp-ring.k-home { filter: drop-shadow(0 0 5px var(--dc-c)); }
.pp-ring.k-away { opacity: .85; }
.pp-ring.k-unknown { stroke-dasharray: 4 7; opacity: .7; }
.pp-ring.k-driving { stroke-dasharray: 9 7; }
[data-dc-anim='1'] .pp-ring.k-driving { animation: pp-march 1.4s linear infinite; }
@keyframes pp-march { to { stroke-dashoffset: -32; } }
.pp-pic { position: absolute; inset: 0; border-radius: 50%; overflow: hidden; display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: calc(var(--av) * .36); color: #fff; letter-spacing: .02em; box-shadow: 0 6px 16px -6px rgb(0 0 0 / .5); }
.pp-pic img { width: 100%; height: 100%; object-fit: cover; display: block; }
.pp-pic.off { filter: grayscale(.6) brightness(.85); }
.pp-bat { position: absolute; right: -9px; bottom: -3px; padding: 0 5px; border-radius: 99px; font-size: .8em; font-weight: 800; line-height: 1.4; background: var(--ml-bg2, #1c1c1c); color: var(--bc); border: 1.5px solid var(--bc); font-variant-numeric: tabular-nums; white-space: nowrap; }
.pp-car { position: absolute; right: -4px; top: -4px; width: 22px; height: 22px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: var(--dc-c, #ffb020); color: #1a1200; }
.pp-car .mi { width: 14px; height: 14px; }
.pp-text { display: flex; flex-direction: column; gap: 1px; min-width: 0; max-width: 100%; }
.pp-name { font-weight: 650; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 3px 0; margin: -3px 0; }
.pp-status { font-size: .8em; opacity: .78; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pp-dist, .pp-seen { font-size: .8em; opacity: .62; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pp.list .pp-items { flex-direction: column; overflow: visible; gap: 12px; padding: 8px 8px 4px; }
.pp.list .pp-item { flex-direction: row; width: 100%; text-align: left; gap: 18px; align-items: center; --av: var(--pp-size, 48px); }
.pp.list .pp-text { flex: 1; }
.pp.grid .pp-items { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(168px, 100%), 1fr)); overflow: visible; gap: 10px; padding: 2px; }
.pp.grid .pp-item { flex-direction: row; width: auto; text-align: left; gap: 16px; align-items: center; padding: 12px 12px 12px 18px; border-radius: calc(var(--dc-radius) * .7); background: rgb(var(--ml-text-rgb) / .06); border: 1px solid rgb(var(--ml-text-rgb) / .1); --av: var(--pp-size, 48px); }
.pp.grid .pp-text, .pp.list .pp-text { align-items: flex-start; flex: 1; }
.pp.stack .pp-items { justify-content: center; flex-wrap: wrap; row-gap: 8px; padding: 10px 0 4px; gap: 0; overflow: visible; }
.pp.stack .pp-item { width: auto; min-width: 0; --av: var(--pp-size, 56px); }
.pp.stack .pp-item + .pp-item { margin-left: calc(var(--av) * -.18); }
.pp.stack .pp-bat { display: none; }
.pp-summary { text-align: center; font-size: .9em; font-weight: 650; opacity: .85; }
/* a narrow tile (a 3 to 6 column card on a phone): a grid or list card stacks its avatar over its text so the text keeps the whole width, and the text wraps instead of truncating */
@container (max-width: 220px) {
  .pp.grid .pp-item, .pp.list .pp-item { flex-direction: column; text-align: center; gap: 8px; padding: 12px; }
  .pp.grid .pp-text, .pp.list .pp-text { align-items: center; }
  .pp.grid .pp-name, .pp.grid .pp-status, .pp.grid .pp-dist, .pp.grid .pp-seen, .pp.list .pp-name, .pp.list .pp-status, .pp.list .pp-dist, .pp.list .pp-seen { white-space: normal; overflow-wrap: anywhere; }
}
`;
