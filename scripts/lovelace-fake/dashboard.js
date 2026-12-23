// The dashboard preview page: renders the generated dashboard (/dashboard.json) with the REAL Doshy bundle on a fake hass of synthetic values, laid out like Home Assistant's
// sections view. `?view=<path or index>&dark=1|0`; the width is the real viewport (set it with the browser, or by resizing the window). window.__dash is for tests.
import './stand-ins.js';
import { makeHass } from './fake-hass.js';
import { collectIds, syntheticWorld } from './dashboard-states.js';
import { GRID, measureFit, renderView } from './dashboard-layout.js';

const q = new URLSearchParams(location.search);
const dark = q.get('dark') !== '0';
document.body.classList.toggle('light', !dark);

const dash = {
  cards: [],
  placeholders: [],
  views: [],
  fit: [],
  view: null,
  columns: 0,
  ready: false,
  notReady: [],
  hass: null,
};
window.__dash = dash;
const pageErrors = []; // page level errors survive a rebuild; card errors (setConfig) are recounted by every build
const cardErrors = [];
Object.defineProperty(dash, 'errors', {
  get: () => [...pageErrors, ...cardErrors],
  enumerable: true,
});
window.addEventListener('error', (e) => pageErrors.push(String(e.message)));
window.addEventListener('unhandledrejection', (e) => pageErrors.push(String(e.reason)));

const finish = () => {
  dash.ready = true;
  document.body.dataset.ready = '1';
};

let dashboard;
try {
  const res = await fetch('/dashboard.json');
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  dashboard = await res.json();
} catch (e) {
  pageErrors.push(`dashboard.json: ${e.message}`);
  document.getElementById('page').textContent = `no dashboard: ${e.message}`;
  finish();
}

if (dashboard) {
  await import('/bundle.js');
  dash.views = dashboard.views.map((v, i) => ({
    index: i,
    path: v.path ?? String(i),
    title: v.title,
    icon: v.icon,
    sections: (v.sections ?? []).length,
  }));
  const want = q.get('view') ?? '0';
  const view =
    dashboard.views.find((v) => v.path === want) ??
    dashboard.views[Number(want)] ??
    dashboard.views[0];
  dash.view = view?.path ?? null;

  const ids = collectIds(dashboard);
  const world = syntheticWorld(ids);
  const hass = { ...makeHass({ dark, states: world.states }), ...world.registry };
  // Home Assistant answers history and statistics asynchronously: the page is not ready until every websocket call it made has been answered (and no new one came for 300 ms)
  let pending = 0;
  let lastCall = 0;
  const callWS = hass.callWS;
  hass.callWS = (msg) => {
    pending++;
    lastCall = Date.now();
    return callWS(msg).finally(() => {
      pending--;
      lastCall = Date.now();
    });
  };
  dash.hass = hass;

  const tabs = document.getElementById('tabs');
  for (const v of dashboard.views) {
    const link = document.createElement('a');
    const params = new URLSearchParams(q);
    params.set('view', v.path);
    link.href = `?${params}`;
    link.className = v === view ? 'on' : '';
    const icon = document.createElement('ha-icon');
    icon.setAttribute('icon', v.icon ?? 'mdi:view-dashboard');
    link.append(icon, v.title);
    tabs.append(link);
  }

  const page = document.getElementById('page');
  const max = view?.max_columns ?? 4;
  page.style.maxWidth = `${max * GRID.maxColumn + (max - 1) * GRID.gap}px`;
  document.getElementById('view').style.padding = `${GRID.pad}px`;
  page.dataset.view = dash.view ?? '';

  let width = 0;
  const build = async () => {
    width = window.innerWidth;
    dash.ready = false;
    delete document.body.dataset.ready;
    dash.cards.length = 0;
    dash.placeholders.length = 0;
    cardErrors.length = 0;
    dash.columns = view
      ? renderView(view, page, {
          hass,
          errors: cardErrors,
          cards: dash.cards,
          placeholders: dash.placeholders,
        })
      : 0;
    document.getElementById('info').textContent =
      `view ${dash.view}, viewport ${width}px (requested ${q.get('w') ?? '-'}x${q.get('h') ?? '-'}), ${dash.columns} section columns, ${dark ? 'dark' : 'light'}`;
    // every card rendered: its body has content; a card that never fills is named in notReady (a test fails on it) after 10 s
    const empty = () =>
      dash.cards.filter((c) => !c.shadowRoot?.querySelector('.dc-body')?.children.length);
    const t0 = Date.now();
    while (empty().length && Date.now() - t0 < 10000) await new Promise((r) => setTimeout(r, 50));
    while ((pending > 0 || Date.now() - lastCall < 300) && Date.now() - t0 < 15000)
      await new Promise((r) => setTimeout(r, 50));
    dash.notReady = empty().map((c) => c.tagName.toLowerCase());
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    dash.fit = measureFit(page);
    finish();
  };
  await build();

  // a window resize that changes the width re-lays the page out (the screenshot script changes only the height, which must not rebuild)
  let timer;
  window.addEventListener('resize', () => {
    clearTimeout(timer);
    timer = setTimeout(() => window.innerWidth !== width && build(), 150);
  });
}
