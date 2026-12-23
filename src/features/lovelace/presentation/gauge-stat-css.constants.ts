// The stylesheet of the stat tile.
export const STAT_CSS = `
.st { position: relative; container-type: inline-size; display: flex; align-items: stretch; gap: 12px; height: 100%; min-height: 92px; flex: 1; }
.st-main { position: relative; z-index: 1; display: flex; flex-direction: column; justify-content: center; gap: 5px; min-width: 0; flex: 1; pointer-events: none; }
.st-head { display: flex; align-items: center; gap: 8px; min-width: 0; font-size: .92em; }
.st-head .st-label { min-width: 0; font-weight: 600; opacity: .85; white-space: normal; overflow-wrap: break-word; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.st-num { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 10px; font-size: 2.7em; line-height: 1.02; }
.st-val { display: inline-flex; flex-wrap: wrap; align-items: baseline; gap: .12em 5px; max-width: 100%; }
.st-val.txt { font-size: .55em; overflow-wrap: anywhere; }
.st-unit { font-size: max(.4em, 11px); font-weight: 600; opacity: .72; }
.st-sec { font-size: .86em; opacity: .72; }
.st-delta { display: inline-flex; align-items: center; gap: 3px; font-size: max(.34em, 11px); font-weight: 650; padding: 3px 9px 3px 6px; border-radius: 999px; background: color-mix(in srgb, var(--tc) 16%, transparent); color: var(--tc); --tc: rgb(var(--ml-text-rgb) / .75); white-space: nowrap; max-width: 100%; overflow: hidden; }
.st-delta .dc-icon { --dc-size: 1.1em; color: inherit; }
.st-delta.good { --tc: #3ddc84; }
.st-delta.bad { --tc: #ff5d5d; }
.st-delta small { font-size: 1em; font-weight: 500; opacity: .7; margin-left: 3px; }
.st-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 2px; }
.st-chip { display: inline-flex; gap: 5px; padding: 3px 9px; border-radius: 999px; background: rgb(var(--ml-text-rgb) / .08); border: 1px solid rgb(var(--ml-text-rgb) / .12); font-size: .78em; white-space: nowrap; }
.st-chip b { font-weight: 500; opacity: .6; }
.st-bg { position: absolute; left: calc(var(--dc-gap) * -1); right: calc(var(--dc-gap) * -1); bottom: calc(var(--dc-gap) * -1); height: 62%; z-index: 0; }
.st-side { position: relative; z-index: 1; flex: 0 0 48%; min-height: 64px; align-self: stretch; }
.st.horizontal .st-side { flex-basis: 34%; align-self: center; height: 52px; min-height: 0; }
.st.vertical { flex-direction: column; gap: 8px; min-height: 124px; }
.st.vertical .st-main { flex: 0 0 auto; justify-content: flex-start; }
.st-flow { position: relative; z-index: 0; flex: 1 1 56px; min-height: 44px; margin: 0 calc(var(--dc-gap) * -1) calc(var(--dc-gap) * -1); }
.st-flow .sp-svg { position: absolute; inset: 0; }
.st.hero { text-align: center; min-height: 128px; }
.st.hero .st-main { align-items: center; justify-content: center; }
.st.hero .st-head, .st.hero .st-num, .st.hero .st-chips { justify-content: center; }
.st.hero .st-num { font-size: var(--hero, 4.4em); }
.st.hero .st-bg { top: calc(var(--dc-gap) * -1); height: auto; opacity: .3; }
.st.hero .st-num { text-shadow: 0 1px 14px rgb(var(--ml-bg1-rgb) / .8); }
.st.wide .st-num { font-size: 3em; }
.st.horizontal .st-num { font-size: 2em; }
.st-ic { display: flex; align-items: center; justify-content: center; width: 44px; height: 44px; border-radius: 50%; flex: none; align-self: center; background: color-mix(in srgb, var(--sc) 18%, transparent); }
.st-ic .dc-icon { color: var(--sc); }
@container (max-width: 200px) { .st-delta small { display: none; } }
`;
