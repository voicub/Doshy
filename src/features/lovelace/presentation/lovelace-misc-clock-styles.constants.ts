// The stylesheet of doshy-clock. Animations sit under [data-dc-anim='1'] so Eco and reduced motion draw still.

const C = 100;

export const CLOCK_CSS = `
.c-wrap { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; text-align: center; flex: 1; min-height: 0; }
.c-wrap.side { flex-direction: row; justify-content: space-evenly; text-align: left; }
.c-text { display: flex; flex-direction: column; align-items: inherit; gap: 6px; min-width: 0; }
.side .c-text { align-items: flex-start; }
.c-greeting { font-size: 1.15em; font-weight: 600; opacity: .88; }
.c-greeting b { color: var(--dc-accent-text); font-weight: 750; }
.c-time { display: flex; align-items: baseline; justify-content: center; gap: .08em; font-family: var(--ml-num-font, inherit); font-variant-numeric: var(--ml-num-variant, tabular-nums); font-weight: 700; letter-spacing: -.03em; line-height: 1; padding: .08em 0; white-space: nowrap; }
.c-sec { font-size: .45em; opacity: .65; letter-spacing: 0; }
.c-ampm { font-size: max(.3em, 11px); opacity: .75; letter-spacing: .04em; margin-left: .25em; }
.c-date { opacity: .8; font-weight: 500; }
.c-chips { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
.side .c-chips { justify-content: flex-start; }
.c-chip .dc-icon { --dc-size: 16px; }
.c-chip.next { border-color: rgb(var(--ml-accent-rgb) / .5); }
.c-zones { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
.c-zone { display: flex; flex-direction: column; align-items: center; padding: 6px 12px; border-radius: calc(var(--dc-radius) * .5); background: rgb(var(--ml-text-rgb) / .06); border: 1px solid rgb(var(--ml-text-rgb) / .1); min-width: 74px; }
.c-zone b { font-family: var(--ml-num-font, inherit); font-variant-numeric: var(--ml-num-variant, tabular-nums); font-size: 1.1em; }
.c-zone span { font-size: max(.72em, 11px); opacity: .7; }
.c-flips { display: flex; align-items: center; gap: .1em; font-size: var(--c-size); line-height: 1; }
.c-pair { display: flex; gap: .06em; }
.c-flip { position: relative; display: flex; align-items: center; justify-content: center; width: .62em; height: 1.04em; border-radius: .1em; background: linear-gradient(rgb(var(--ml-text-rgb) / .14) 50%, rgb(var(--ml-text-rgb) / .07) 50%); border: 1px solid rgb(var(--ml-text-rgb) / .12); font-family: var(--ml-num-font, inherit); font-weight: 750; overflow: hidden; box-shadow: 0 .06em .12em rgb(0 0 0 / .25); }
.c-flip::after { content: ''; position: absolute; left: 0; right: 0; top: 50%; height: max(1px, .02em); background: rgb(0 0 0 / .45); }
.c-colon { font-weight: 800; opacity: .7; padding: 0 .04em; }
.c-flipsec .c-flip { width: .66em; height: .9em; font-size: .5em; }
.c-fap { font-size: max(.22em, 11px); font-weight: 700; opacity: .75; align-self: flex-end; margin: 0 0 .2em .3em; }
[data-dc-anim='1'] .c-flip { animation: c-flip .6s cubic-bezier(.2, .9, .25, 1) both; transform-origin: 50% 0; }
@keyframes c-flip { from { transform: perspective(300px) rotateX(-80deg); opacity: .2; } }
.c-face { width: var(--c-side); height: var(--c-side); flex: none; }
.c-hand { transform-box: view-box; transform-origin: ${C}px ${C}px; }
[data-dc-anim='1'] .c-hand { transition: transform .45s cubic-bezier(.3, 1.5, .5, 1); }
[data-dc-anim='1'] .c-hand.sec { transition: transform .25s cubic-bezier(.3, 2, .5, 1); }
`;
