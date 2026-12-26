// The fake Lovelace page: loads the card bundle, builds the cards of a scenario (?s=name) at a width (?w=390) in dark or light (?dark=0), and exposes window.__fake for tests.
import './stand-ins.js';
import { COMPARE_CARDS } from './stand-ins-builtin.js';
import { applyTheme, themeName } from './ha-themes.js';
import { makeHass } from './fake-hass.js';

const q = new URLSearchParams(location.search);
const themed = applyTheme(themeName(q));
const dark = themed.dark;
const width = Number(q.get('w') || 390);
document.getElementById('grid').style.width = `${width}px`;
const forcedCols = Number(q.get('cols') || 0);

const errors = [];
window.addEventListener('error', (e) => errors.push(String(e.message)));
window.addEventListener('unhandledrejection', (e) => errors.push(String(e.reason)));

const list = await (await fetch('/scenarios.json')).json();
const scenarios = {};
for (const f of list) {
  try {
    Object.assign(scenarios, (await import(`/scenarios/${f}`)).scenarios);
  } catch (e) {
    errors.push(`scenario file ${f} did not load: ${e.message}`); // a half written scenario file must not take the page down
  }
}
window.__fakeDefaults = q.get('defaults') ? JSON.parse(q.get('defaults')) : undefined;
await import('/bundle.js');

let hass = makeHass({ dark });
hass = { ...hass, themes: { darkMode: dark, theme: themed.theme } };
const cards = [];
const frames = { count: 0 };
(function loop() {
  frames.count++;
  requestAnimationFrame(loop);
})();

function push() {
  hass = { ...hass, states: { ...hass.states } };
  for (const c of cards) c.hass = hass;
}

// Home Assistant hands cards a NEW hass object, with a new entity object for what changed, on every update: replacing (never mutating) is what the cards' change detection relies on
function apply(id, next) {
  hass = { ...hass, states: { ...hass.states, [id]: next } };
  for (const c of cards) c.hass = hass;
}

function build(name) {
  const sc = scenarios[name];
  const grid = document.getElementById('grid');
  grid.innerHTML = '';
  cards.length = 0;
  document.getElementById('title').textContent =
    `scenario ${name} at ${width}px, theme ${themed.theme}${q.get('compare') ? ', built-in cards first' : ''}`;
  if (!sc) {
    grid.textContent = `unknown scenario ${name}; known: ${Object.keys(scenarios).join(', ')}`;
    return;
  }
  // ?compare=1 puts Home Assistant's own tile and entities cards (stand-ins) in front; ?nolook=1 draws every card in the default look (scenarios that set a look of their own lose it)
  const items = [...(q.get('compare') ? COMPARE_CARDS : []), ...sc.cards];
  for (const item of items) {
    if (q.get('nolook') && (item.config ?? item).look) delete (item.config ?? item).look;
    const cell = document.createElement('div');
    cell.className = 'cell';
    let cols = item.cols ?? 12;
    const config = item.config ?? item;
    const tag = String(config.type).replace(/^custom:/, '');
    const el = document.createElement(tag);
    // ?cols=6: every card as a half width section card (a 6 of 12 column card on a phone), but never narrower than the card's own minimum
    if (forcedCols) cols = Math.max(forcedCols, el.getGridOptions?.().min_columns ?? 1);
    cell.style.gridColumn = `span ${cols}`;
    if (item.rows) cell.style.height = `${item.rows * 58}px`;
    // Home Assistant assigns these properties on every card element it creates (a card with a member of the same name breaks: doshy-weather once had a layout() method).
    el.layout = 'grid';
    el.isPanel = false;
    el.preview = false;
    try {
      el.setConfig(config);
    } catch (e) {
      cell.innerHTML = `<pre style="color:#f88;white-space:pre-wrap">setConfig error: ${String(e.message)}</pre>`;
      grid.append(cell);
      continue;
    }
    el.hass = hass;
    cell.append(el);
    grid.append(cell);
    cards.push(el);
  }
}

window.__fake = {
  get hass() {
    return hass;
  },
  set hass(v) {
    hass = v;
  },
  cards,
  errors,
  frames,
  push,
  build,
  /** switch the Home Assistant theme live: new variables on <html> and a new hass with the new theme, as Home Assistant does */
  setTheme(name) {
    const t = applyTheme(name);
    hass = { ...hass, themes: { darkMode: t.dark, theme: t.theme } };
    for (const c of cards) c.hass = hass;
  },
  scenarios,
  setState(id, state, attrs = {}) {
    const cur = hass.states[id] ?? { entity_id: id, state: '', attributes: {} };
    apply(id, {
      ...cur,
      state: String(state),
      attributes: { ...cur.attributes, ...attrs },
      last_changed: new Date().toISOString(),
    });
  },
  apply,
  get calls() {
    return hass.calls;
  },
};
build(q.get('s') || Object.keys(scenarios)[0]);

// ?editor=<index of the card in the scenario>: mounts the card's visual editor (with the ha-form stand-in) under the grid, wired to the card like Home Assistant's dialog does
if (q.get('editor') !== null) {
  const idx = Number(q.get('editor') || 0);
  const item = scenarios[q.get('s') || Object.keys(scenarios)[0]].cards[idx];
  const editor = document.createElement('doshy-editor');
  const state = { config: item.config ?? item, changes: 0 };
  editor.setConfig(state.config);
  editor.hass = hass;
  editor.addEventListener('config-changed', (e) => {
    state.config = e.detail.config;
    state.changes++;
    cards[0]?.setConfig(state.config);
    cards[0].hass = hass;
    editor.setConfig(state.config);
  });
  document.getElementById('editor').append(editor);
  window.__fake.editor = { el: editor, state };
}
document.body.dataset.ready = '1';
