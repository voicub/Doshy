// Real input for the benchmark scenarios: mouse events through CDP, so the app sees what a person's mouse or finger would send (pointer events, hover, drag).
import { sleep } from './runtime-cdp.mjs';

/** The centre of the first visible element matching `selector` whose label (aria-label or text) contains `text` (case-insensitive); null when none. */
export async function centerOf(ev, selector, text = '') {
  return ev(`(() => {
    const want = ${JSON.stringify(text.toLowerCase())};
    for (const el of document.querySelectorAll(${JSON.stringify(selector)})) {
      const label = ((el.getAttribute('aria-label') || '') + ' ' + (el.textContent || '')).toLowerCase();
      if (want && !label.includes(want)) continue;
      let r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      if (r.bottom < 0 || r.top > innerHeight) {
        el.scrollIntoView({ block: 'center' }); // a long menu: bring the row up
        r = el.getBoundingClientRect();
      }
      if (r.right < 0 || r.left > innerWidth || r.bottom < 0 || r.top > innerHeight) continue;
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
    return null;
  })()`);
}

export async function clickAt(tab, x, y) {
  await tab.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await tab.send('Input.dispatchMouseEvent', {
    type: 'mousePressed',
    x,
    y,
    button: 'left',
    clickCount: 1,
  });
  await tab.send('Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    x,
    y,
    button: 'left',
    clickCount: 1,
  });
}

/** Click the element (`selector`, label contains `text`); throws when it is not on screen. */
export async function click(tab, ev, selector, text = '') {
  const c = await centerOf(ev, selector, text);
  if (!c) throw new Error(`nothing to click: ${selector} ${text}`);
  await clickAt(tab, c.x, c.y);
}

/** Press a mouse button at `from`, move to `to` in `steps` moves spread over `ms`, release. A real orbit or pan. */
export async function drag(tab, from, to, { steps = 60, ms = 3000 } = {}) {
  await tab.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: from.x, y: from.y });
  await tab.send('Input.dispatchMouseEvent', {
    type: 'mousePressed',
    x: from.x,
    y: from.y,
    button: 'left',
    buttons: 1,
    clickCount: 1,
  });
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    await tab.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: from.x + (to.x - from.x) * t,
      y: from.y + (to.y - from.y) * t,
      button: 'left',
      buttons: 1,
    });
    await sleep(ms / steps);
  }
  await tab.send('Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    x: to.x,
    y: to.y,
    button: 'left',
    buttons: 0,
    clickCount: 1,
  });
}

/** Move the pointer (no button) along a zig-zag over `box` for `ms`: what hovering over the scene looks like to the page. */
export async function hoverSweep(tab, box, { ms = 4000, steps = 80 } = {}) {
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    await tab.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: box.x + box.w * (0.5 + 0.45 * Math.sin(t * 9)),
      y: box.y + box.h * (0.5 + 0.45 * Math.cos(t * 7)),
    });
    await sleep(ms / steps);
  }
}

export const canvasBox = (ev) =>
  ev(
    `(() => { const r = document.querySelector('canvas').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`,
  );
