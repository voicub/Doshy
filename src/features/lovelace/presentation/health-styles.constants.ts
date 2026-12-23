// The stylesheet of doshy-health: a person's header, activity rings, tiles, sleep and trend plates, one line compact. Atelier first: hairlines, small eyebrow labels and serif
// tabular numerals (the Look's numeral font), no glow. Motion only under [data-dc-anim='1']; targets are 44px on coarse pointers.

export const HEALTH_CSS = `
.hc { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
.hc-people { display: grid; gap: 14px; grid-template-columns: minmax(0, 1fr); min-width: 0; }
.hc.row .hc-people { grid-template-columns: repeat(auto-fit, minmax(min(100%, 250px), 1fr)); }
.hc-person { display: flex; flex-direction: column; gap: 12px; min-width: 0; container: hcp / inline-size; }
.hc.many .hc-person { padding: 12px; border-radius: calc(var(--dc-radius) * .7); background: rgb(var(--ml-text-rgb) / .05); border: 1px solid rgb(var(--ml-text-rgb) / .12); }
.hc.stack.many .hc-person + .hc-person { margin-top: 0; }
.hc-head { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 10px; min-width: 0; }
.hc-av { position: relative; flex: none; width: 36px; height: 36px; border-radius: 50%; display: flex; align-items: center; justify-content: center; overflow: hidden; font-weight: 700; font-size: .85em; color: #fff; letter-spacing: .02em; }
.hc-av img { width: 100%; height: 100%; object-fit: cover; display: block; }
.hc-who { display: flex; flex-direction: column; min-width: 0; flex: 1 1 6em; }
.hc-name { font-weight: 650; font-size: 1.02em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hc-sub { display: flex; flex-wrap: wrap; gap: 2px 8px; font-size: .78em; opacity: .8; min-width: 0; }
.hc-act { white-space: nowrap; }
.hc-fresh.stale { text-decoration: underline dotted; text-underline-offset: 2px; }
.hc-eye { font-size: max(.68em, 11px); letter-spacing: .12em; text-transform: uppercase; opacity: .82; font-weight: 650; }
.hc-num { font-family: var(--ml-num-font, Georgia, 'Times New Roman', serif); font-variant-numeric: var(--ml-num-variant, tabular-nums); font-weight: 600; letter-spacing: -.01em; line-height: 1.05; white-space: nowrap; }
.hc-unit { font-size: .78em; opacity: .8; margin-left: .25em; font-weight: 500; }
.hc-goal { font-size: max(.74em, 11px); opacity: .8; font-variant-numeric: tabular-nums; }
.hc-rule { height: 0; border: 0; border-top: 1px solid rgb(var(--ml-text-rgb) / .14); margin: 0; }

/* rings */
.hc-rings { display: flex; align-items: center; justify-content: center; gap: 20px; min-width: 0; }
.hc-ringbox { position: relative; flex: none; width: var(--hc-ring, 132px); height: var(--hc-ring, 132px); }
.hc-ringbox svg { width: 100%; height: 100%; transform: rotate(-90deg); overflow: visible; }
.hc-track { fill: none; stroke: rgb(var(--ml-text-rgb) / .12); stroke-linecap: round; }
.hc-arc { fill: none; stroke: var(--dc-c, var(--dc-accent)); stroke-linecap: round; stroke-dasharray: 100; stroke-dashoffset: var(--hc-off, 100); }
[data-dc-anim='1'] .hc-arc { animation: hc-fill 1s cubic-bezier(.25, .8, .25, 1) both; transition: stroke-dashoffset .6s ease; }
@keyframes hc-fill { from { stroke-dashoffset: 100; } }
.hc-core { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 2px; pointer-events: none; }
.hc-core .hc-num { font-size: 1.5em; }
.hc-legend { display: flex; flex-direction: column; gap: 6px; flex: 1; min-width: 0; max-width: 380px; }
.hc-lrow { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 8px; min-width: 0; }
.hc-dot { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--dc-c, var(--dc-accent)); align-self: center; }
.hc-lrow .hc-eye { flex: 1 1 8em; min-width: 0; }
.hc-val { display: inline-flex; align-items: baseline; gap: 8px; margin-left: auto; white-space: nowrap; }
.hc-lrow .hc-num { font-size: 1.05em; }

/* tiles */
.hc-tiles { display: grid; gap: 10px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 112px), 1fr)); min-width: 0; }
.hc-tile { display: flex; flex-direction: column; gap: 4px; padding: 10px 12px; min-width: 0; border-radius: calc(var(--dc-radius) * .6); background: rgb(var(--ml-text-rgb) / .05); border: 1px solid rgb(var(--ml-text-rgb) / .12); }
.hc-tile .hc-num { font-size: 1.7em; }
.hc-tile .hc-num.long { font-size: 1.2em; }
.hc-bar { position: relative; height: 3px; border-radius: 2px; background: rgb(var(--ml-text-rgb) / .12); overflow: hidden; }
.hc-bar > i { position: absolute; inset: 0 auto 0 0; width: calc(var(--hc-frac, 0) * 100%); background: var(--dc-c, var(--dc-accent)); border-radius: inherit; }
.hc-range { font-size: max(.74em, 11px); opacity: .8; font-variant-numeric: tabular-nums; }
.hc-tile.off .hc-num { opacity: .55; }
.hc-tile.stale .hc-num { text-decoration: underline dotted; text-underline-offset: 5px; }

/* sleep */
.hc-sleep { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.hc-sleephead { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
.hc-sleephead .hc-num { font-size: 2em; }
.hc-stages { display: flex; height: 10px; border-radius: 5px; overflow: hidden; gap: 2px; background: rgb(var(--ml-text-rgb) / .08); }
.hc-stage { flex: var(--hc-w, 1) 1 0; min-width: 2px; background: var(--dc-c, var(--dc-accent)); }
.hc-stagekey { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: max(.76em, 11px); }
.hc-stagekey span { display: inline-flex; align-items: center; gap: 5px; font-variant-numeric: tabular-nums; }
.hc-week { display: flex; align-items: flex-end; gap: 6px; height: 64px; }
.hc-col { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 4px; height: 100%; justify-content: flex-end; }
.hc-col > i { width: 100%; max-width: 28px; height: calc(var(--hc-frac, 0) * 100% - 14px); min-height: 2px; border-radius: 3px 3px 0 0; background: var(--dc-c, var(--dc-accent)); opacity: .85; }
.hc-col > span { font-size: max(.66em, 11px); opacity: .8; letter-spacing: .06em; text-transform: uppercase; height: 10px; line-height: 10px; }
.hc-col.today > i { opacity: 1; }

/* trend */
.hc-trends { display: grid; gap: 10px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr)); }
.hc-trend { display: flex; flex-direction: column; gap: 6px; padding: 10px 12px; min-width: 0; border-radius: calc(var(--dc-radius) * .6); background: rgb(var(--ml-text-rgb) / .05); border: 1px solid rgb(var(--ml-text-rgb) / .12); }
.hc-trendhead { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 2px 8px; }
.hc-trendhead .hc-num { white-space: normal; }
.hc-trendhead .hc-num { font-size: 1.5em; }
.hc-graph { height: var(--hc-gh, 64px); min-width: 0; }
.hc-graph svg { width: 100%; height: 100%; }
.hc-line { fill: none; stroke: var(--dc-c, var(--dc-accent)); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
.hc-area { fill: var(--dc-c, var(--dc-accent)); fill-opacity: .12; stroke: none; }
.hc-bars rect { fill: var(--dc-c, var(--dc-accent)); fill-opacity: .8; }
.hc-goalline { stroke: rgb(var(--ml-text-rgb) / .35); stroke-width: 1; stroke-dasharray: 3 3; vector-effect: non-scaling-stroke; }
.hc-daylabels { display: grid; grid-template-columns: repeat(var(--n, 7), 1fr); text-align: center; font-size: max(.66em, 11px); opacity: .8; letter-spacing: .06em; text-transform: uppercase; }
.hc-trendfoot { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 8px; font-size: max(.74em, 11px); opacity: .82; font-variant-numeric: tabular-nums; }

/* compact */
.hc-line1 { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; min-width: 0; }
.hc-line1 .hc-head { flex: 1 1 190px; }
.hc-stats { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px; flex: 0 1 auto; min-width: 0; }
.hc-mini { position: relative; flex: none; width: 40px; height: 40px; }
.hc-mini svg { width: 100%; height: 100%; transform: rotate(-90deg); }
.hc-mini .hc-track, .hc-mini .hc-arc { stroke-width: 5; }
.hc-stat { display: flex; flex-direction: column; min-width: 0; }
.hc-stat .hc-num { font-size: 1.15em; }
.hc-spacer { flex: 1; }

/* privacy and empty states */
.hc-reveal { margin-left: auto; white-space: nowrap; appearance: none; font: inherit; color: inherit; cursor: pointer; background: rgb(var(--ml-text-rgb) / .08); border: 1px solid rgb(var(--ml-text-rgb) / .22); border-radius: 999px; padding: 4px 12px; font-size: .78em; min-height: 28px; }
.hc-reveal:hover { background: rgb(var(--ml-accent-rgb) / .2); }
.hc-reveal:focus-visible { outline: 2px solid var(--dc-accent); outline-offset: 2px; }
.hc-hidden .hc-num { letter-spacing: .08em; }
.hc-empty { min-width: 0; overflow-wrap: anywhere; display: flex; flex-direction: column; gap: 6px; padding: 10px 12px; border-radius: calc(var(--dc-radius) * .6); border: 1px dashed rgb(var(--ml-text-rgb) / .28); font-size: .9em; }
.hc-empty b { font-weight: 650; }
.hc-empty ul { margin: 0; padding-left: 1.2em; opacity: .88; font-size: .92em; }
.hc-foot { margin: 0; font-size: max(.74em, 11px); opacity: .8; text-align: center; letter-spacing: .02em; }
.hc-note { font-size: .78em; opacity: .85; }
@media (pointer: coarse) { .hc-reveal { min-height: 44px; padding: 8px 16px; } .hc-tile, .hc-trend { min-height: 44px; } .hc-lrow[data-act], .hc-stat[data-act] { min-height: 44px; align-items: center; } .hc-av { width: 44px; height: 44px; } .hc-name[data-act] { min-height: 44px; display: flex; align-items: center; } }
@container hcp (max-width: 330px) { .hc-rings { flex-direction: column; align-items: stretch; gap: 12px; } .hc-ringbox { align-self: center; } .hc-legend { max-width: none; } }
`;
