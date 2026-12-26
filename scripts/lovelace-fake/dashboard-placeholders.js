// The built-in Home Assistant cards on the preview page: `heading` is drawn as a heading, the stacks lay out their children, every other built-in card is a clearly labelled
// dashed placeholder box of about the height the real card has. Home Assistant draws these itself; this page only shows how much room they take.

const ROW = 40;
const HEIGHTS = {
  tile: (c) => 56 + (c.features?.length ?? 0) * 40,
  entities: (c) => 48 + ROW * Math.max(1, c.entities?.length ?? 1),
  'entity-filter': () => 48 + ROW * 3, // only the entities that pass the filter are listed: a few rows is what an owner sees (the placeholder cannot run the filter)
  glance: (c) => 110 + 80 * Math.floor(((c.entities?.length ?? 1) - 1) / (c.columns ?? 5)),
  thermostat: () => 220,
  humidifier: () => 220,
  'alarm-panel': () => 300,
  map: () => 300,
  calendar: () => 420,
  'todo-list': () => 300,
  logbook: () => 260,
  'history-graph': () => 200,
  'statistics-graph': () => 200,
  statistic: () => 100,
  'statistics-graph-card': () => 200,
  'picture-entity': () => 180,
  'picture-glance': () => 180,
  'picture-elements': () => 200,
  picture: () => 180,
  markdown: (c) => 40 + 24 * Math.max(1, String(c.content ?? '').split('\n').length),
  button: () => 100,
  sensor: () => 120,
  gauge: () => 150,
  light: () => 160,
  'weather-forecast': () => 200,
  'media-control': () => 160,
  area: () => 200,
  iframe: () => 240,
  'energy-distribution': () => 260,
  'energy-usage-graph': () => 260,
  'energy-sources-table': () => 200,
};
const heightOf = (c) =>
  (HEIGHTS[c.type] ?? (c.type.startsWith('energy-') ? () => 220 : () => 100))(c);

const el = (tag, css, text) => {
  const n = document.createElement(tag);
  if (css) n.style.cssText = css;
  if (text !== undefined) n.textContent = text;
  return n;
};

const countOf = (c) => {
  const n = Array.isArray(c.entities) ? c.entities.length : c.entity ? 1 : 0;
  return n ? `${n} ${n === 1 ? 'entity' : 'entities'}` : '';
};

/** A chip for a heading or the view badges: an icon letter, a name when asked for, and the state. */
export function chip(badge, hass) {
  const id = typeof badge === 'string' ? badge : badge.entity;
  const st = hass.states[id];
  const box = el(
    'span',
    'display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 12px;border-radius:16px;background:var(--secondary-background-color);font:500 13px Roboto,system-ui,sans-serif;white-space:nowrap',
  );
  box.className = 'chip';
  if (badge.show_icon !== false) {
    const icon = document.createElement('ha-icon');
    icon.setAttribute(
      'icon',
      badge.show_entity_picture
        ? `mdi:account-circle`
        : (st?.attributes?.icon ?? `mdi:${id?.split('.')[0]}`),
    );
    icon.style.setProperty('--mdc-icon-size', '18px');
    box.append(icon);
  }
  const name = badge.show_name === false ? '' : (st?.attributes?.friendly_name ?? id);
  const state =
    badge.show_state === false
      ? ''
      : [st?.state, st?.attributes?.unit_of_measurement].filter(Boolean).join(' ');
  box.append(el('span', '', [name, state].filter(Boolean).join(' ')));
  return box;
}

function heading(card, hass) {
  const sub = card.heading_style === 'subtitle';
  const row = el(
    'div',
    `display:flex;align-items:center;gap:8px;min-height:32px;padding:0 4px;${sub ? 'opacity:.75' : ''}`,
  );
  row.className = 'heading';
  if (card.icon) {
    const icon = document.createElement('ha-icon');
    icon.setAttribute('icon', card.icon);
    row.append(icon);
  }
  row.append(
    el(
      'span',
      `font:${sub ? '500 14px' : '500 20px'} Roboto,system-ui,sans-serif;letter-spacing:.2px;flex:1`,
      card.heading ?? '',
    ),
  );
  for (const b of card.badges ?? []) row.append(chip(b, hass));
  return row;
}

/**
 * The iframe card `custom:doshy-card`: a labelled dashed box of the card's own shape (its `height` is a ratio or pixels). It cannot show Doshy here (no Doshy, no ingress); the real card
 * does. A `lazy` card that would wait for a tap on this screen is drawn as the card draws it: its name and a "Show 3D" button.
 */
export function iframeBox(card, ctx) {
  const [, kind, name] = /^(room|rack)(?::\s*(.*))?$/i.exec(String(card.view ?? '').trim()) ?? [];
  const phone = window.matchMedia('(max-width: 599px)').matches;
  const waits = card.lazy === true || (card.lazy === 'phone' && phone);
  const label =
    kind?.toLowerCase() === 'rack'
      ? name
        ? `3D view of ${name}`
        : 'Your rack in 3D'
      : name
        ? `3D view of ${name}`
        : 'Your home in 3D';
  const css =
    'box-sizing:border-box;border:1.5px dashed var(--divider-color,#888);border-radius:12px;color:var(--secondary-text-color);font:11px/1.4 monospace;overflow:hidden';
  let node;
  if (waits) {
    node = el(
      'div',
      `${css};display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 16px`,
    );
    node.append(
      el('span', 'color:var(--primary-text-color);font:14px Roboto,system-ui,sans-serif', label),
      el(
        'button',
        'min-height:44px;min-width:44px;font:14px Roboto,system-ui,sans-serif;color:var(--primary-color);background:none;border:1px solid var(--primary-color);border-radius:6px;padding:4px 12px',
        'Show 3D',
      ),
    );
  } else {
    const height = String(card.height ?? '16/9');
    const shape = /^\d+$/.test(height)
      ? `height:${height}px`
      : `aspect-ratio:${height.replace('/', ' / ')}`;
    node = el('div', `${css};padding:10px 12px;${shape}`);
    node.append(
      el('div', 'color:var(--primary-text-color);font-size:12px', `iframe card: ${label}`),
      el(
        'div',
        '',
        `view ${card.view ?? '3d'}, ${card.interactive ? 'taps switch devices' : 'view only'}, height ${height}, lazy ${card.lazy ?? false}`,
      ),
      el(
        'div',
        '',
        'the real card shows Doshy here (it needs the add-on or an https Doshy address)',
      ),
    );
  }
  node.className = 'placeholder iframe3d';
  node.dataset.type = card.type;
  ctx.placeholders.push({ type: card.type, node });
  return node;
}

function box(card, ctx) {
  const stub = el(
    'div',
    `box-sizing:border-box;min-height:${heightOf(card)}px;border:1.5px dashed var(--divider-color,#888);border-radius:12px;padding:10px 12px;font:11px/1.4 monospace;color:var(--secondary-text-color);overflow:hidden`,
  );
  stub.className = 'placeholder';
  stub.dataset.type = card.type;
  const title =
    card.title ??
    card.name ??
    (card.entity ? ctx.hass.states[card.entity]?.attributes?.friendly_name : '') ??
    '';
  stub.append(
    el('div', 'color:var(--primary-text-color);font-size:12px', `built-in card: ${card.type}`),
  );
  stub.append(el('div', '', [title, countOf(card)].filter(Boolean).join(' - ')));
  ctx.placeholders.push({ type: card.type, node: stub });
  return stub;
}

function stack(card, ctx, css) {
  const wrap = el('div', css);
  wrap.dataset.type = card.type;
  for (const child of card.cards ?? []) {
    const n = ctx.render(child);
    if (n) wrap.append(n);
  }
  return wrap;
}

/** A built-in card as an element: a heading, a stack (children laid out) or a placeholder box. */
export function builtIn(card, ctx) {
  if (card.type === 'heading') return heading(card, ctx.hass);
  if (card.type === 'horizontal-stack') {
    const w = stack(card, ctx, 'display:flex;gap:8px');
    for (const k of w.children) k.style.flex = '1 1 0';
    return w;
  }
  if (card.type === 'vertical-stack')
    return stack(card, ctx, 'display:flex;flex-direction:column;gap:8px');
  if (card.type === 'grid')
    return stack(
      card,
      ctx,
      `display:grid;grid-template-columns:repeat(${card.columns ?? 2},minmax(0,1fr));gap:8px`,
    );
  return box(card, ctx);
}
