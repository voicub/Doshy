// Lays a `type: sections` view out like Home Assistant: a grid of section columns (as many as fit, at most `max_columns`), each section a 12 column grid whose rows are 56 px with
// an 8 px gap. Doshy cards are the real elements; built-in cards come from dashboard-placeholders.js. Hidden cards (`visibility`) are never created, as in Home Assistant.
import { builtIn, chip, iframeBox } from './dashboard-placeholders.js';
import { visible } from './dashboard-visibility.js';

// Tuned so a 390 px phone gets 1 column, 800 px 2, 1024 px 3 and 1366 px 4. Home Assistant's real gaps are a little wider and its sidebar takes 256 px on a desktop, so the real
// column count is often one lower; the page has no sidebar.
export const GRID = { pad: 12, gap: 16, minColumn: 320, maxColumn: 500, row: 56, rowGap: 8 };

export const columnCount = (view, width) => {
  const max = view.max_columns ?? 4;
  const avail = Math.min(width - 2 * GRID.pad, max * GRID.maxColumn + (max - 1) * GRID.gap);
  return Math.min(max, Math.max(1, Math.floor((avail + GRID.gap) / (GRID.minColumn + GRID.gap))));
};

const rowsHeight = (n) => n * GRID.row + (n - 1) * GRID.rowGap;

function problem(ctx, card, message) {
  ctx.errors.push(`${card.type}: ${message}`);
  const box = document.createElement('pre');
  box.className = 'card-error';
  box.style.cssText =
    'margin:0;padding:8px;border:1.5px solid #e53935;border-radius:12px;color:#ff8a80;background:#e5393522;white-space:pre-wrap;font:12px monospace';
  box.textContent = `${card.type}\n${message}`;
  return box;
}

function doshyElement(card, ctx) {
  const tag = String(card.type).replace(/^custom:/, '');
  if (!customElements.get(tag)) return problem(ctx, card, 'this card is not in the bundle');
  const node = document.createElement(tag);
  try {
    node.setConfig(card);
  } catch (e) {
    return problem(ctx, card, `setConfig error: ${String(e.message)}`);
  }
  node.hass = ctx.hass;
  ctx.cards.push(node);
  return node;
}

/** One card (any level) as an element, or null when its `visibility` hides it. */
export function renderCard(card, ctx) {
  if (!visible(card, ctx.hass.states)) return null;
  if (card.type === 'custom:doshy-card') return iframeBox(card, ctx); // Doshy's own page in a frame: no Doshy on this page
  return String(card.type).startsWith('custom:doshy-')
    ? doshyElement(card, ctx)
    : builtIn(card, { ...ctx, render: (c) => renderCard(c, ctx) });
}

/** A top level card in its grid cell: `grid_options.columns` of 12 (default 12) and `rows` (a fixed height; absent, the card's own height). */
function cell(card, node) {
  const box = document.createElement('div');
  box.className = 'cell';
  const { columns = 12, rows } = card.grid_options ?? {};
  box.style.gridColumn = `span ${columns === 'full' ? 12 : Math.min(12, columns)}`;
  if (typeof rows === 'number') {
    box.style.height = `${rowsHeight(rows)}px`;
    box.dataset.rows = String(rows);
    node.style.height = '100%';
  }
  box.append(node);
  return box;
}

function section(sec, ctx, count) {
  const box = document.createElement('section');
  box.className = 'section';
  box.style.gridColumn = `span ${Math.min(sec.column_span ?? 1, count)}`;
  let shown = 0;
  for (const card of sec.cards ?? []) {
    const node = renderCard(card, ctx);
    if (!node) continue;
    box.append(cell(card, node));
    shown++;
  }
  return shown ? box : null;
}

/** Fills `root` with the badges row and the sections of the view at the current viewport width. */
export function renderView(view, root, ctx) {
  root.replaceChildren();
  const count = columnCount(view, document.documentElement.clientWidth);
  if (view.badges?.length) {
    const row = document.createElement('div');
    row.className = 'badges';
    for (const b of view.badges) if (visible(b, ctx.hass.states)) row.append(chip(b, ctx.hass));
    root.append(row);
  }
  const grid = document.createElement('div');
  grid.className = 'sections';
  grid.style.gridTemplateColumns = `repeat(${count}, minmax(0, 1fr))`;
  for (const sec of view.sections ?? []) {
    if (!visible(sec, ctx.hass.states)) continue;
    const node = section(sec, ctx, count);
    if (node) grid.append(node);
  }
  root.append(grid);
  return count;
}

/** Doshy cards with `rows` whose content is taller than the rows give them (Home Assistant would clip them): `[{ card, rows, given, content, needs }]` (`needs` is rows). */
export function measureFit(root) {
  const out = [];
  for (const box of root.querySelectorAll('.cell[data-rows]')) {
    const node = box.firstElementChild;
    const plate = node?.shadowRoot?.querySelector('ha-card');
    if (!plate || plate.scrollHeight <= plate.clientHeight + 4) continue;
    out.push({
      card: node.tagName.toLowerCase(),
      rows: Number(box.dataset.rows),
      given: Math.round(box.getBoundingClientRect().height),
      content: plate.scrollHeight,
      needs: Math.ceil((plate.scrollHeight + GRID.rowGap) / (GRID.row + GRID.rowGap)),
    });
  }
  return out;
}
