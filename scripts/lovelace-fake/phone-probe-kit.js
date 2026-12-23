// The measuring helpers of the phone probe (phone-probe.js), for the phone audit (phone-audit.mjs): thresholds, geometry, clipping, text boxes, touch-action, hit areas, hover rules.
// Loaded first; it only defines `window.__probeKit`.
(() => {
  /** Property names Home Assistant (or the platform) assigns to a card element: a class member with one of these names is replaced and breaks the card. */
  const ASSIGNED_BY_HA = ['layout', 'isPanel', 'preview', 'lovelace', 'editMode', 'narrow'];
  const TAP_FLOOR = 24; // WCAG 2.2 AA (2.5.8) minimum target size, css px
  const TAP_GOOD = 43.5; // 44 css px: Apple HIG and WCAG 2.5.5 (AAA), less half a pixel of rounding
  const MIN_TEXT = 10.75; // 11 css px, less a quarter pixel of rounding: below this a phone cannot be read comfortably
  const HARD_MIN_TEXT = 9;
  const ROW_PX = 56; // Home Assistant sections view: one grid row
  const ROW_GAP = 8;
  /** Home Assistant draws these itself (the fake page draws a placeholder glyph): not ours to measure */
  const OPAQUE = new Set(['ha-icon', 'ha-state-icon', 'ha-form', 'ha-svg-icon']);
  const CONTROL = 'button, input, select, textarea, [data-drag]';
  const INTERACTIVE =
    'button, a[href], input, select, textarea, [role=button], [role=switch], [role=slider], [data-act], [data-drag], [tabindex]:not([tabindex="-1"])';

  const px = (v) => Number.parseFloat(v) || 0;
  const area = (r) => Math.max(0, r.width) * Math.max(0, r.height);
  const inter = (a, b) => {
    const left = Math.max(a.left, b.left);
    const top = Math.max(a.top, b.top);
    const right = Math.min(a.right, b.right);
    const bottom = Math.min(a.bottom, b.bottom);
    return { left, top, right, bottom, width: right - left, height: bottom - top };
  };
  const hostOf = (n) => n.parentNode?.host ?? null;
  const parentEl = (el) => el.parentElement ?? hostOf(el);

  /** a short readable selector inside the card: tag.class > tag.class (the last three steps) */
  function sel(el, card) {
    const steps = [];
    for (let n = el; n && n !== card && steps.length < 3; n = parentEl(n)) {
      const cls = typeof n.className === 'string' ? n.className : (n.className?.baseVal ?? '');
      const first = cls.trim().split(/\s+/).filter(Boolean).slice(0, 2).join('.');
      const act = n.getAttribute?.('data-act');
      steps.unshift(`${n.localName}${first ? `.${first}` : ''}${act ? `[act=${act}]` : ''}`);
    }
    return steps.join(' > ');
  }

  /** every element in a card's shadow tree, nested open shadow roots included, `style` left out */
  function* elements(root) {
    for (const el of root.querySelectorAll('*')) {
      if (el.localName === 'style') continue;
      yield el;
      if (el.shadowRoot && !OPAQUE.has(el.localName)) yield* elements(el.shadowRoot);
    }
  }

  const scrollerX = (cs) => cs.overflowX === 'auto' || cs.overflowX === 'scroll';
  const clipping = (cs) => cs.overflowX !== 'visible' || cs.overflowY !== 'visible';

  /** The ancestors of `el` (up to and including the card's `ha-card`) that clip it, with the rect each one clips to. */
  function clippers(el, shell) {
    const out = [];
    for (let n = parentEl(el); n; n = parentEl(n)) {
      const cs = getComputedStyle(n);
      if (clipping(cs) && n.localName !== 'svg' && !(n.localName === 'ha-card' && n !== shell)) {
        const r = n.getBoundingClientRect();
        out.push({ el: n, cs, rect: r });
      } else if (clipping(cs) && n.localName === 'svg' && cs.overflowX !== 'visible')
        out.push({ el: n, cs, rect: n.getBoundingClientRect() });
      if (n === shell) break;
    }
    return out;
  }

  /** the product of the opacities up the tree: an element at 0 is not visible whatever its own style says */
  function effectiveOpacity(el, shell) {
    let o = 1;
    for (let n = el; n; n = parentEl(n)) {
      o *= Number(getComputedStyle(n).opacity);
      if (n === shell) break;
    }
    return o;
  }

  const hasOwnText = (el) =>
    [...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim().length > 0);

  /** the box of an element's own text (its glyphs, not the line box), wider than the element when the text overflows it */
  function textRect(el) {
    let box = null;
    for (const n of el.childNodes) {
      if (n.nodeType !== 3 || !n.nodeValue.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) {
        if (!r.width || !r.height) continue;
        box = box
          ? {
              left: Math.min(box.left, r.left),
              top: Math.min(box.top, r.top),
              right: Math.max(box.right, r.right),
              bottom: Math.max(box.bottom, r.bottom),
            }
          : { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
      }
    }
    if (!box) return null;
    // the line box is taller than the glyphs (ascent and descent room): measure the middle 76% of it, or a big digit in a tight tile reads as cut off when it is not
    const trim = (box.bottom - box.top) * 0.12;
    const core = { ...box, top: box.top + trim, bottom: box.bottom - trim };
    return { ...core, width: core.right - core.left, height: core.bottom - core.top };
  }

  /** effective font size in css px: an SVG text is scaled by the transform of its viewBox */
  function fontPx(el, cs) {
    const size = px(cs.fontSize);
    if (el instanceof SVGElement && typeof el.getScreenCTM === 'function') {
      const m = el.getScreenCTM();
      if (m) return size * Math.hypot(m.a, m.b);
    }
    return size;
  }

  /** What a finger may do starting on `el`: the intersection of `touch-action` up the tree (a `none` anywhere takes both). */
  function panAllowed(el, shell) {
    let x = true;
    let y = true;
    for (let n = el; n; n = parentEl(n)) {
      const ta = getComputedStyle(n).touchAction;
      if (ta === 'none') return { x: false, y: false };
      if (ta.includes('pan-x') || ta.includes('pan-y')) {
        if (!ta.includes('pan-x')) x = false;
        if (!ta.includes('pan-y')) y = false;
      }
      if (n === shell) break;
    }
    return { x, y };
  }

  /** The area that takes a tap: the box of the element plus an absolutely positioned `::before` or `::after` (the invisible hit area the base sheet gives small buttons). */
  function hitRect(el, r) {
    let box = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    const own = getComputedStyle(el);
    for (const p of ['::before', '::after']) {
      const cs = getComputedStyle(el, p);
      if (cs.content === 'none' || cs.position !== 'absolute') continue;
      const left = r.left + px(own.borderLeftWidth) + px(cs.left);
      const top = r.top + px(own.borderTopWidth) + px(cs.top);
      box = {
        left: Math.min(box.left, left),
        top: Math.min(box.top, top),
        right: Math.max(box.right, left + px(cs.width)),
        bottom: Math.max(box.bottom, top + px(cs.height)),
      };
    }
    return { ...box, width: box.right - box.left, height: box.bottom - box.top };
  }

  /** sample points (screen css px) along a stroked path or line */
  function lineSamples(g) {
    if (typeof g.getTotalLength !== 'function' || typeof g.getScreenCTM !== 'function') return [];
    const m = g.getScreenCTM();
    let total = 0;
    try {
      total = g.getTotalLength();
    } catch {
      return [];
    }
    if (!m || total < 12) return [];
    const step = Math.max(3, total / 400);
    const pts = [];
    for (let l = 0; l <= total; l += step) {
      const p = g.getPointAtLength(l);
      pts.push({ x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f });
    }
    return pts;
  }

  function hoverSheet(card) {
    const bad = [];
    const visit = (rules, gated) => {
      for (const rule of rules) {
        if (rule.cssRules && rule.media) {
          visit(rule.cssRules, gated || /hover:\s*hover/.test(rule.media.mediaText));
        } else if (rule.cssRules && !rule.selectorText) {
          visit(rule.cssRules, gated);
        } else if (rule.selectorText?.includes(':hover') && !gated) {
          bad.push(
            rule.selectorText
              .split(',')
              .find((s) => s.includes(':hover'))
              ?.trim() ?? '',
          );
        }
      }
    };
    for (const style of card.shadowRoot?.querySelectorAll('style') ?? [])
      try {
        visit(style.sheet?.cssRules ?? [], false);
      } catch {
        /* cross origin sheet: not ours */
      }
    return bad;
  }

  /** member names a card class defines that Home Assistant or the platform would overwrite */
  function memberCollisions(card) {
    const builtin = new Set();
    for (let p = HTMLElement.prototype; p; p = Object.getPrototypeOf(p))
      for (const n of Object.getOwnPropertyNames(p)) builtin.add(n);
    const ours = new Set(Object.getOwnPropertyNames(document.createElement(card.localName))); // a fresh one: the page has assigned layout, isPanel and preview to this one
    for (
      let p = Object.getPrototypeOf(card);
      p && p !== HTMLElement.prototype;
      p = Object.getPrototypeOf(p)
    )
      for (const n of Object.getOwnPropertyNames(p)) ours.add(n);
    const out = [];
    for (const n of ours) {
      if (n === 'constructor') continue;
      if (ASSIGNED_BY_HA.includes(n))
        out.push(`${n}: Home Assistant assigns this property to every card element`);
      else if (builtin.has(n) && !['connectedCallback', 'disconnectedCallback'].includes(n))
        out.push(`${n}: shadows an HTMLElement member`);
    }
    return out;
  }

  window.__probeKit = {
    ASSIGNED_BY_HA,
    TAP_FLOOR,
    TAP_GOOD,
    MIN_TEXT,
    HARD_MIN_TEXT,
    ROW_PX,
    ROW_GAP,
    OPAQUE,
    CONTROL,
    INTERACTIVE,
    px,
    area,
    inter,
    hostOf,
    parentEl,
    sel,
    elements,
    scrollerX,
    clipping,
    clippers,
    effectiveOpacity,
    hasOwnText,
    textRect,
    fontPx,
    panAllowed,
    hitRect,
    lineSamples,
    hoverSheet,
    memberCollisions,
  };
})();
