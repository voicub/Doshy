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

/** The cards of a section that spans more than one column: a card that is 12 columns wide (or has no width) takes the full width of the section (`columns: full`). */
export function widen(cards, span) {
  if (span <= 1) return cards;
  return cards.map((card) =>
    (card.grid_options?.columns ?? 12) === 12
      ? { ...card, grid_options: { ...card.grid_options, columns: 'full' } }
      : card,
  );
}

/** The shape of every 3D card: a width to height ratio, so a phone gets a short card and a desktop a tall one. */
export const HEIGHT_3D = '4/3';

/** The constructors for one dashboard. `look` (a preset id or null) is written on every Doshy card when set; unset, the integration's own default look applies to all. `dashboardPath` is the dashboard's `url_path` (the navigation actions need it). */
export function makeCards({ look = null, dashboardPath = 'doshy-home' } = {}) {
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
  /** The action that opens a view of this dashboard (`navigation_path` must start with a slash). */
  const go = (path) => ({ action: 'navigate', navigation_path: `/${dashboardPath}/${path}` });
  /**
   * The iframe card that shows Doshy's 3D home (`view: 3d`) or one room of the plan (`view: room:<name>`): interactive, so a tap switches a device. `lazy: phone` makes it a "Show 3D"
   * button on a phone (under 600 px wide) until it is tapped: an iframe with a 3D scene is heavy, and an interactive one takes the touch away from the page's scrolling.
   */
  const view3d = (view, extra = {}) =>
    ha(
      'custom:doshy-card',
      { view, height: HEIGHT_3D, interactive: true, lazy: 'phone', ...extra },
      { cols: 12, rows: 'auto' },
    );
  const heading = (title, icon, where = {}, badges = []) =>
    ha(
      'heading',
      {
        heading: title,
        heading_style: 'title',
        ...(icon ? { icon } : {}),
        ...(badges.length ? { badges } : {}),
      },
      where,
    );
  /**
   * One section: a heading (with optional state badges), then the cards; `span` is how many columns wide the section is on a big screen. In Home Assistant a section that spans two
   * columns has a grid twice as wide, so a card of 12 columns is only half of it and would sit beside the next card: in a spanned section a card of 12 columns takes the full width.
   */
  const section = (title, icon, cards, { span = 1, where = {}, badges = [] } = {}) => ({
    type: 'grid',
    ...(span > 1 ? { column_span: span } : {}),
    cards: widen([heading(title, icon, where, badges), ...cards.filter(Boolean)], span),
  });
  return { doshy, ha, heading, section, go, view3d };
}

/** A state badge of a heading or a view: the icon and the state of one entity. */
export const badge = (entity, extra = {}) => ({
  type: 'entity',
  entity,
  show_name: false,
  show_state: true,
  show_icon: true,
  ...extra,
});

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
