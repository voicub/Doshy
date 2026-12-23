// Small constructors shared by every view: a Doshy card, a built-in card, a section with its heading, and the screen conditions that make the layout responsive.
// A card is plain data. Key order is the order the YAML is written in: type first, then the card's own options, then grid_options and visibility.

/** Screen widths the dashboard swaps layouts at (CSS media queries, evaluated by Home Assistant in the browser). */
export const SCREEN = {
  phone: '(max-width: 599px)',
  notPhone: '(min-width: 600px)',
  tablet: '(min-width: 800px)',
  desktop: '(min-width: 1024px)',
  kiosk: '(max-width: 1100px)',
};

export const screen = (query) => ({ condition: 'screen', media_query: query });
export const stateIn = (entity, states) => ({ condition: 'state', entity, state: states });
export const stateNot = (entity, states) => ({ condition: 'state', entity, state_not: states });

/** `{ cols, rows, show, when }` become `grid_options` and `visibility` (`show` is a SCREEN query, `when` a list of extra conditions). */
function placement({ cols, rows, show, when = [] } = {}) {
  const out = {};
  if (cols || rows)
    out.grid_options = { ...(cols ? { columns: cols } : {}), ...(rows ? { rows } : {}) }; // rows: a number, or 'auto'
  const visibility = [...(show ? [screen(show)] : []), ...when];
  if (visibility.length) out.visibility = visibility;
  return out;
}

/** The constructors for one dashboard. `look` (a preset id or null) is written on every Doshy card when set; unset, the integration's own default look applies to all. */
export function makeCards({ look = null } = {}) {
  /** A Doshy card: `doshy('climate', { entity }, { cols: 12, rows: 6 })`. */
  const doshy = (name, config = {}, where = {}) => ({
    type: `custom:doshy-${name}`,
    ...(look ? { look: { preset: look } } : {}),
    ...config,
    // `auto`: the card takes the height of its content (a card with a number of rows is clipped when its content is taller, which depends on the width it gets)
    ...placement({ rows: 'auto', ...where }),
  });
  /** A built-in Home Assistant card. */
  const ha = (type, config = {}, where = {}) => ({ type, ...config, ...placement(where) });
  const heading = (title, icon, where = {}) =>
    ha('heading', { heading: title, heading_style: 'title', ...(icon ? { icon } : {}) }, where);
  /** One section: a heading, then the cards; `span` is how many columns wide the section is on a big screen. */
  const section = (title, icon, cards, { span = 1, where = {} } = {}) => ({
    type: 'grid',
    ...(span > 1 ? { column_span: span } : {}),
    cards: [heading(title, icon, where), ...cards.filter(Boolean)],
  });
  return { doshy, ha, heading, section };
}

/** A switch that drives a light or a fan has no icon of its own in Home Assistant (it would show a plain toggle): give it the one that says what it does. */
export const switchIcon = (id) => {
  if (!id.startsWith('switch.')) return null;
  if (/fan|ventilat|extractor|hood/.test(id)) return 'mdi:fan';
  if (/light|lamp/.test(id)) return 'mdi:ceiling-light';
  return null;
};

/** The ids of a list as `{ entity }` rows, with optional display names and the icon of a light or fan switch. */
export const rows = (ids, names = {}) =>
  ids.map((id) => {
    const icon = switchIcon(id);
    return { entity: id, ...(names[id] ? { name: names[id] } : {}), ...(icon ? { icon } : {}) };
  });

/** The first `n` of a list. */
export const top = (ids, n) => ids.slice(0, n);
