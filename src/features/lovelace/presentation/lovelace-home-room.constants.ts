// The stylesheet of the Room card (the orb styles come from lovelace-home-orb.constants). The mood layer fades slowly; the presence ping runs only at the full tier.

export const ROOM_CSS = `
.room { position: relative; display: flex; flex-direction: column; gap: 12px; }
.mood { position: absolute; inset: calc(var(--dc-gap) * -1); z-index: 0; pointer-events: none; transition: background 1s ease, opacity 1s ease;
  background: radial-gradient(130% 100% at 15% 0%, color-mix(in srgb, var(--mood-c) calc(var(--mood-a) * 100%), transparent), transparent 72%); }
.room > :not(.mood) { position: relative; z-index: 1; }
.r-head { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 10px; }
.r-title { flex: 1 1 8em; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.r-title .dc-title { flex: none; font-size: 1.2em; white-space: normal; overflow-wrap: anywhere; }
.r-sub { font-size: .82em; opacity: .75; }
.pres { display: inline-flex; align-items: center; gap: 7px; padding: 4px 11px 4px 9px; border-radius: 999px; font-size: .8em; font-weight: 650; background: rgb(var(--ml-text-rgb) / .08); border: 1px solid rgb(var(--ml-text-rgb) / .12); transition: background .4s, border-color .4s; flex: none; }
.pres .dot { position: relative; width: 9px; height: 9px; border-radius: 50%; background: rgb(var(--ml-text-rgb) / .35); }
.pres.occupied { background: color-mix(in srgb, var(--dc-accent2) 20%, transparent); border-color: color-mix(in srgb, var(--dc-accent2) 55%, transparent); }
.pres.occupied .dot { background: var(--dc-accent2); box-shadow: 0 0 8px var(--dc-accent2); }
.pres .dot::after { content: ''; position: absolute; inset: 0; border-radius: 50%; border: 2px solid var(--dc-accent2); opacity: 0; }
[data-dc-anim='1'] .pres.occupied .dot::after { animation: pres-ping 2.4s ease-out infinite; }
@keyframes pres-ping { 0% { transform: scale(1); opacity: .8; } 100% { transform: scale(3.2); opacity: 0; } }
.r-chips { display: flex; flex-wrap: wrap; gap: 8px; }
.r-chips .dc-chip { font-weight: 650; padding: 5px 12px 5px 9px; }
.r-chips .dc-icon { --dc-size: 18px; color: var(--dc-accent); }
.rorbs { display: flex; flex-wrap: wrap; gap: 12px 12px; padding: 6px 2px 2px; }
.rorbs .li { --orb-size: var(--room-orb, 44px); border-radius: 14px; }
.rorbs .act { flex-direction: column; gap: 5px; padding: 3px; text-align: center; }
.rorbs .li-name { font-size: .8em; font-weight: 600; max-width: calc(var(--room-orb, 44px) + 24px); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rscenes { display: flex; gap: 8px; overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: none; padding: 6px 2px; margin: -6px -2px; }
.rscenes::-webkit-scrollbar { display: none; }
.rscene { display: inline-flex; align-items: center; gap: 7px; flex: none; padding: 7px 14px 7px 10px; border-radius: 999px; font-size: .85em; font-weight: 650; background: rgb(var(--ml-text-rgb) / .08); border: 1px solid rgb(var(--ml-text-rgb) / .14); transition: background .3s, border-color .3s, transform .12s; }
.rscene:active { transform: scale(.96); }
.rscene .dc-icon { --dc-size: 18px; color: var(--dc-accent); }
.rscene.on { background: color-mix(in srgb, var(--dc-accent) 24%, transparent); border-color: color-mix(in srgb, var(--dc-accent) 65%, transparent); }
.rtiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 8px; }
.rtile { display: flex; flex-direction: column; gap: 6px; padding: 10px; min-width: 0; border-radius: calc(var(--dc-radius) * .6); background: rgb(var(--ml-text-rgb) / .06); border: 1px solid rgb(var(--ml-text-rgb) / .1); transition: background .3s, border-color .3s; }
.rtile .dc-icon { --dc-size: 22px; color: rgb(var(--ml-text-rgb) / .65); transition: color .3s; }
.rtile.on { background: color-mix(in srgb, var(--tile-c, var(--dc-accent)) 16%, transparent); border-color: color-mix(in srgb, var(--tile-c, var(--dc-accent)) 50%, transparent); }
.rtile.on .dc-icon { color: var(--tile-c, var(--dc-accent)); }
.rtile-name { font-size: .78em; opacity: .75; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rtile-value { font-weight: 700; font-variant-numeric: tabular-nums; font-size: .95em; }
/* touch: the chips and scene pills are 25 to 34 px tall, so each gets an invisible 44 px hit area */
@media (pointer: coarse) {
  .rscene, .pres, .r-chips .dc-chip { position: relative; }
  .rscene::before, .pres::before, .r-chips .dc-chip::before { content: ''; position: absolute; inset: min(0px, calc((100% - 44px) / 2)) 0; }
}
`;
