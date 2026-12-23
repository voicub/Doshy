// The page side of the phone audit (scripts/lovelace-fake/phone-audit.mjs): `window.__phoneProbe()` inspects every card the fake page currently shows and returns the defects it
// finds as plain data, `{ cards: [{ tag, width, height, defects: [{ kind, sev, sel, detail }] }] }`. Pure measurement: it reads layout and computed style, changes nothing.
// Severities: high = the user loses content or cannot use a control; medium = poor on a phone; low = polish; info = only recorded (scrollers, tooltip triggers).
// Chrome and WebKit differ in painting, never in the geometry this reads, so the same probe is valid in both.
(() => {
  const {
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
  } = window.__probeKit;

  function inspect(card, index) {
    const defects = [];
    const add = (kind, sev, el, detail) =>
      defects.push({
        kind,
        sev,
        sel: el ? sel(el, card.shadowRoot?.querySelector('ha-card')) : '',
        detail,
      });
    const tag = card.localName;
    const rect = card.getBoundingClientRect();
    const shell = card.shadowRoot?.querySelector('ha-card.dc') ?? null;
    const body = shell?.querySelector('.dc-body') ?? null;
    const vw = document.documentElement.clientWidth;
    const meta = { tag, index, width: Math.round(rect.width), height: Math.round(rect.height) };
    if (card.hidden) return { ...meta, defects };

    for (const msg of memberCollisions(card)) add('member-collision', 'high', null, msg);
    for (const s of [...new Set(hoverSheet(card))]) add('hover-ungated', 'medium', null, s);

    if (!shell || !body || !body.children.length) {
      add('empty', 'high', null, 'the card drew nothing');
      return { ...meta, defects };
    }
    const note = body.querySelector('.dc-note');
    if (note && /could not draw/.test(note.textContent ?? ''))
      add('draw-error', 'high', note, note.textContent.trim().slice(0, 120));
    if (rect.height < 20) add('no-height', 'high', null, `${Math.round(rect.height)} px tall`);
    if (rect.right > vw + 1 || rect.left < -1)
      add(
        'card-outside-viewport',
        'high',
        null,
        `${Math.round(rect.left)}..${Math.round(rect.right)} of ${vw}`,
      );

    // ---- sections view sizing ------------------------------------------------------------------------------------------------------
    const opts = typeof card.getGridOptions === 'function' ? card.getGridOptions() : null;
    const size = typeof card.getCardSize === 'function' ? card.getCardSize() : null;
    if (opts) {
      const { columns, rows, min_columns: min } = opts;
      if (!(columns === 'full' || (Number.isInteger(columns) && columns >= 1 && columns <= 12)))
        add('grid-options', 'medium', null, `columns ${columns}`);
      if (min !== undefined && !(columns === 'full' || min <= columns))
        add('grid-options', 'medium', null, `min_columns ${min} above columns ${columns}`);
      if (Number.isInteger(rows) && !card.parentElement?.style.height) {
        const want = rows * ROW_PX + (rows - 1) * ROW_GAP;
        const have = rect.height;
        if (have > want * 1.12 + 4)
          add(
            'rows-too-small',
            have > want * 1.4 ? 'high' : 'medium',
            null,
            `content ${Math.round(have)} px, ${rows} rows give ${want}`,
          );
        else if (want > have * 1.6 && want - have > 90)
          add(
            'rows-too-large',
            'low',
            null,
            `content ${Math.round(have)} px, ${rows} rows give ${want}`,
          );
      }
    }
    if (size !== null && (!Number.isFinite(size) || size < 1 || size > 40))
      add('card-size', 'medium', null, `getCardSize ${size}`);

    // ---- every text, control and graphic ---------------------------------------------------------------------------------------------
    const texts = [];
    const lines = [];
    const shellRect = shell.getBoundingClientRect();
    let lowest = 0;
    let deepest = 0; // the lowest edge of anything a person reads or touches: texts, controls, drawings (a decorative glow that spills past the card is not content)
    for (const el of elements(card.shadowRoot)) {
      if (el === shell) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      const isSvgGeom = el instanceof SVGGeometryElement;
      if (
        isSvgGeom &&
        cs.stroke !== 'none' &&
        px(cs.strokeWidth) > 0 &&
        Number(cs.strokeOpacity) > 0.15
      ) {
        if (el.closest('.dc-tip')) continue;
        lines.push({ el, svg: el.ownerSVGElement });
      }
      if (!r.width && !r.height) continue;
      if (effectiveOpacity(el, shell) < 0.05) continue;
      if (cs.position !== 'absolute' || r.height > 0)
        lowest = Math.max(lowest, el === body ? 0 : r.bottom);

      const clips = clippers(el, shell);
      const scroller = clips.find((c) => scrollerX(c.cs) && c.el !== shell);
      const text = hasOwnText(el) ? textRect(el) : null;

      // what a box really shows, short of the card's own edge: a label an inner box clips does not reach below the card, a scrolling body ends at its own edge
      const inner = (box) => clips.reduce((v, c) => (c.el === shell ? v : inter(v, c.rect)), box);
      if (text) deepest = Math.max(deepest, inner(text).bottom);
      if (
        el.matches?.(`${INTERACTIVE}, svg, canvas, img`) &&
        cs.pointerEvents !== 'none' &&
        r.height > 12 &&
        !el.closest('.dc-tip, [aria-hidden=true]')
      )
        deepest = Math.max(deepest, inner(r).bottom);
      if (text) {
        const fs = fontPx(el, cs);
        if (fs < HARD_MIN_TEXT) add('small-text', 'high', el, `${fs.toFixed(1)} px`);
        else if (fs < MIN_TEXT) add('small-text', 'medium', el, `${fs.toFixed(1)} px`);
        // an element that clips its own text (overflow hidden, ellipsis) shows only its own box of it
        const textClips = clipping(cs) ? [{ el, cs, rect: r }, ...clips] : clips;
        let visible = text;
        for (const c of textClips) visible = inter(visible, c.rect);
        const shown = Math.max(0, visible.width) * Math.max(0, visible.height);
        const full = area(text);
        // text is cut off when a side is lost; losing the top or bottom edge of a line box costs the glyphs little, so that counts only past 40%
        const lostAcross = text.width > 0 && visible.width < text.width * 0.85;
        const lostDown = text.height > 0 && visible.height < text.height * 0.6;
        if (full > 0 && (lostAcross || lostDown) && !scroller) {
          const cutBy = textClips.find((c) => area(inter(text, c.rect)) < full * 0.9);
          const ellipsis = textClips.some((c) => c.cs.textOverflow === 'ellipsis');
          const w = Math.max(0, visible.width);
          if (ellipsis)
            add(
              'ellipsis',
              w < 48 ? 'medium' : 'low',
              el,
              `${Math.round(w)} px of ${Math.round(text.width)} px`,
            );
          else if (cutBy)
            add(
              'text-clipped',
              'high',
              el,
              `${Math.round((1 - shown / full) * 100)}% hidden by ${sel(cutBy.el, shell)}`,
            );
        }
        const lineHeight = px(cs.lineHeight) || fs * 1.3;
        const pill =
          /chip|pill|badge/.test(el.className?.baseVal ?? el.className ?? '') ||
          px(cs.borderTopLeftRadius) >= 99;
        const holder = pill ? el : null;
        if (holder && text.height > lineHeight * 1.7 && !scroller)
          add('pill-wrap', 'medium', el, `${Math.round(text.height / lineHeight)} lines`);
        const vis = inter(visible, shellRect); // what is really shown: a truncated label ends at its ellipsis
        if (area(vis) > 0) texts.push({ el, box: vis });
      }

      if (el.matches?.(INTERACTIVE) && el !== shell && !el.hasAttribute('disabled')) {
        let visible = r;
        for (const c of clips) visible = inter(visible, c.rect);
        const w = Math.max(0, visible.width);
        const h = Math.max(0, visible.height);
        if (area(r) > 0 && w * h < area(r) * 0.8 && !scroller)
          add(
            'control-clipped',
            'high',
            el,
            `${Math.round(w)}x${Math.round(h)} of ${Math.round(r.width)}x${Math.round(r.height)}`,
          );
        // a real control (a button, a field, a handle) must reach 44 px; a data surface (a bar, a cell, a tile) that opens details is held to 44 px at the low level and 24 px at medium
        const hit = hitRect(el, r);
        const small = Math.min(hit.width, hit.height);
        const size = `${Math.round(hit.width)}x${Math.round(hit.height)} px`;
        if (el.matches(CONTROL)) {
          if (small < TAP_FLOOR) add('tap-target', 'high', el, size);
          else if (small < TAP_GOOD) add('tap-target', 'medium', el, size);
        } else if (small < TAP_FLOOR) add('tap-target', 'medium', el, size);
        else if (small < TAP_GOOD) add('tap-target', 'low', el, size);
        const ta = cs.touchAction;
        if (ta === 'auto' && !el.matches('input, select, textarea, a[href]'))
          add(
            'touch-action-auto',
            'medium',
            el,
            'a tap can wait 300 ms or zoom: use touch-action: manipulation',
          );
        const pan = panAllowed(el, shell);
        const share = area(r) / Math.max(1, area(shellRect));
        if (!pan.y && !pan.x && share > 0.45 && shellRect.height > 180)
          add(
            'scroll-trap',
            'medium',
            el,
            `a finger here cannot scroll the page (${Math.round(share * 100)}% of the card)`,
          );
        if (el.hasAttribute('data-drag') && pan.x && pan.y)
          add('drag-scrolls', 'high', el, 'a drag handle that lets the browser scroll');
      } else if (el.hasAttribute?.('data-tip') && Math.min(r.width, r.height) < TAP_FLOOR) {
        add('tip-target', 'info', el, `${Math.round(r.width)}x${Math.round(r.height)} px`);
      }

      if (scrollerX(cs) && el.scrollWidth > el.clientWidth + 1 && el !== shell) {
        const snap = cs.scrollSnapType !== 'none';
        const chain = cs.overscrollBehaviorX === 'contain' || cs.overscrollBehaviorX === 'none';
        add(
          'scroller',
          'info',
          el,
          `${el.scrollWidth} in ${el.clientWidth} px; snap ${snap}; contain ${chain}`,
        );
        if (!chain)
          add(
            'scroller-chain',
            'low',
            el,
            'horizontal scroller without overscroll-behavior-x: contain',
          );
      }
    }

    if (deepest > shellRect.bottom - px(getComputedStyle(shell).borderBottomWidth) + 2)
      add(
        'content-clipped',
        'high',
        null,
        `${Math.round(deepest - shellRect.bottom)} px of content below the card's edge`,
      );
    // text on text
    for (let i = 0; i < texts.length; i++)
      for (let j = i + 1; j < texts.length; j++) {
        const a = texts[i];
        const b = texts[j];
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
        const x = inter(a.box, b.box);
        if (x.width < 3 || x.height < 3) continue;
        if (area(x) > 0.2 * Math.min(area(a.box), area(b.box)))
          add(
            'text-overlap',
            'high',
            a.el,
            `with ${sel(b.el, shell)} (${Math.round(x.width)}x${Math.round(x.height)} px)`,
          );
      }
    // text on a drawn line
    const sampled = lines
      .map((l) => ({ ...l, pts: lineSamples(l.el) }))
      .filter((l) => l.pts.length);
    for (const t of texts) {
      const box = {
        left: t.box.left + 1,
        right: t.box.right - 1,
        top: t.box.top + 1,
        bottom: t.box.bottom - 1,
      };
      for (const l of sampled) {
        if (l.svg && l.svg.contains(t.el)) continue;
        const hit = l.pts.filter(
          (p) => p.x > box.left && p.x < box.right && p.y > box.top && p.y < box.bottom,
        ).length;
        if (hit >= 3) {
          add('text-over-line', 'medium', t.el, `${sel(l.el, shell)} crosses the text`);
          break;
        }
      }
    }
    if (rect.height > 160 && lowest && shellRect.bottom - lowest > shellRect.height * 0.4)
      add(
        'dead-space',
        'low',
        null,
        `${Math.round(shellRect.bottom - lowest)} px empty at the bottom of ${Math.round(shellRect.height)}`,
      );
    return { ...meta, size, grid: opts, defects };
  }

  window.__phoneProbe = () => {
    const doc = document.documentElement;
    const page = [];
    if (doc.scrollWidth > doc.clientWidth + 1)
      page.push({
        kind: 'page-overflow-x',
        sev: 'high',
        sel: '',
        detail: `${doc.scrollWidth} px in a ${doc.clientWidth} px viewport`,
      });
    // the fake page (scenarios) or the dashboard preview page (a whole generated dashboard view)
    const cards = window.__fake?.cards ?? window.__dash.cards;
    return { viewport: doc.clientWidth, page, cards: cards.map(inspect) };
  };
})();
