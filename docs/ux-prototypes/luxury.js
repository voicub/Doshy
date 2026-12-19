/* The viewer: device frame, theme and switches, hash routing, and the small interactions of the reference screens. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const html = document.documentElement;
  const dev = $('#device'), scaler = $('#scaler'), stage = $('#vstage');
  const TOUCH_DEFAULT = { phone: true, pi: true, desktop: false };
  const STATUSES = ['default', 'redgreen', 'blueyellow'];
  const S = { device: 'desktop', theme: 'atelier', scene: 'live', status: 'default', eco: false, touch: false, accent: 'brass', pane: 'appearance' };

  /* ---------- hash routing: #device/theme/scene[/eco,touch,mouse,redgreen,blueyellow,acc-slate] ---------- */
  const fmt = () => {
    const f = [];
    if (S.eco) f.push('eco');
    if (S.touch !== TOUCH_DEFAULT[S.device]) f.push(S.touch ? 'touch' : 'mouse');
    if (S.status !== 'default') f.push(S.status);
    if (S.accent !== 'brass') f.push(`acc-${S.accent}`);
    return `#${S.device}/${S.theme}/${S.scene}${f.length ? `/${f.join(',')}` : ''}`;
  };
  const parse = () => {
    const [d, t, sc, fl = ''] = location.hash.slice(1).split('/');
    const f = fl.split(',');
    S.device = LX.SIZES[d] ? d : 'desktop';
    S.theme = LX.THEMES.some((x) => x[0] === t) ? t : 'atelier';
    S.scene = LX.screens[sc] ? sc : 'live';
    S.eco = f.includes('eco');
    S.touch = f.includes('touch') ? true : f.includes('mouse') ? false : TOUCH_DEFAULT[S.device];
    S.status = STATUSES.find((x) => f.includes(x)) || 'default';
    S.accent = (f.find((x) => x.startsWith('acc-')) || 'acc-brass').slice(4);
    if (!LX.ACCENTS.some((a) => a[0] === S.accent)) S.accent = 'brass';
  };

  const set = (patch) => {
    if (patch.device && patch.device !== S.device && patch.touch === undefined) patch.touch = TOUCH_DEFAULT[patch.device];
    Object.assign(S, patch);
    if (fmt() !== location.hash) location.hash = fmt();
    apply();
  };

  /* ---------- frame and scale ---------- */
  const fit = () => {
    const [w, h] = LX.SIZES[S.device];
    const cs = getComputedStyle(stage);
    const aw = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const ah = stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const k = Math.min(aw / w, ah / h, 1);
    scaler.style.width = `${Math.round(w * k)}px`;
    scaler.style.height = `${Math.round(h * k)}px`;
    dev.style.width = `${w}px`;
    dev.style.height = `${h}px`;
    dev.style.transform = `scale(${k})`;
    scaler.dataset.scale = k.toFixed(3);
  };

  const accentVars = () => {
    const a = LX.ACCENTS.find((x) => x[0] === S.accent);
    const rgb = a && a[2] && (LX.scheme(S.theme) === 'light' ? a[3] : a[2]);
    ['--accent', '--accent-rgb', '--accent-hi', '--accent-hi-rgb', '--focus'].forEach((p) => dev.style.removeProperty(p));
    if (!rgb) return;
    dev.style.setProperty('--accent', `rgb(${rgb})`);
    dev.style.setProperty('--accent-hi', `rgb(${rgb})`);
    dev.style.setProperty('--focus', `rgb(${rgb})`);
    dev.style.setProperty('--accent-rgb', rgb);
    dev.style.setProperty('--accent-hi-rgb', rgb);
  };

  const sync = () => {
    $$('[data-dev]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.dev === S.device));
    $$('[data-theme-btn]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.themeBtn === S.theme));
    $$('[data-status-btn]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.statusBtn === S.status));
    $('#v-eco').setAttribute('aria-pressed', S.eco);
    $('#v-touch').setAttribute('aria-pressed', S.touch);
    $$('#vtabs button').forEach((b) => b.setAttribute('aria-current', b.dataset.scene === S.scene ? 'page' : 'false'));
  };

  const apply = () => {
    const sch = LX.scheme(S.theme);
    for (const el of [html, dev]) {
      el.dataset.theme = S.theme;
      el.dataset.scheme = sch;
      if (S.status === 'default') delete el.dataset.status;
      else el.dataset.status = S.status;
    }
    html.toggleAttribute('data-lite', S.eco);
    dev.dataset.device = S.device;
    dev.dataset.scene = S.scene;
    dev.classList.toggle('is-touch', S.touch);
    accentVars();
    const keep = $('.dlg-pane', dev);
    const top = keep ? keep.scrollTop : 0;
    dev.innerHTML = LX.screens[S.scene](S.device, S);
    const pane = $('.dlg-pane', dev);
    if (pane) pane.scrollTop = top;
    showPane(S.pane);
    sync();
    fit();
    if (S.scene === 'palette') $('.pal-in input', dev).focus({ preventScroll: true });
  };

  const showPane = (id) => {
    $$('[data-pane-btn]', dev).forEach((b) => {
      const on = b.dataset.paneBtn === id;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on);
    });
    $$('.pane', dev).forEach((p) => (p.hidden = p.dataset.pane !== id));
  };

  /* ---------- interactions inside the frame ---------- */
  const fmtTime = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const track = (el) => el.style.setProperty('--p', `${((el.value - el.min) / (el.max - el.min)) * 100}%`);

  dev.addEventListener('click', (e) => {
    const t = e.target.closest('[data-go],[data-set-theme],[data-set-status],[data-set-accent],[data-tab],[data-pane-btn],.seg button,.chip.is-filter');
    if (!t) return;
    const d = t.dataset;
    if (d.go) return set({ scene: d.go });
    if (d.setTheme) return set({ theme: d.setTheme });
    if (d.setStatus) return set({ status: d.setStatus });
    if (d.setAccent) return set({ accent: d.setAccent });
    if (d.paneBtn) {
      S.pane = d.paneBtn;
      return showPane(d.paneBtn);
    }
    if (d.tab) {
      $$('.tab', dev).forEach((b) => {
        b.classList.toggle('is-active', b === t);
        b.setAttribute('aria-selected', b === t);
      });
      $$('.tab-pane', dev).forEach((p) => (p.hidden = p.dataset.pane !== d.tab));
      $$('.sheet-f', dev).forEach((f) => (f.hidden = f.dataset.for !== d.tab));
      return;
    }
    if (t.matches('.seg button')) {
      if (t.disabled) return;
      $$('button', t.parentElement).forEach((b) => b.setAttribute('aria-pressed', b === t));
      return;
    }
    if (t.matches('.chip.is-filter')) {
      t.classList.toggle('is-on');
      t.setAttribute('aria-pressed', t.classList.contains('is-on'));
    }
  });

  dev.addEventListener('change', (e) => {
    const a = e.target.dataset.act;
    if (a === 'eco') set({ eco: e.target.checked });
    if (a === 'touch') set({ touch: e.target.checked });
  });

  dev.addEventListener('input', (e) => {
    const el = e.target;
    if (el.matches('input[type=range]')) {
      track(el);
      if (el.dataset.fmt === 'time') $('#time-out .numeral-value', dev).textContent = fmtTime(+el.value);
      else {
        const o = el.closest('.rng-row');
        if (o) $('.numeral-value', o).textContent = el.value;
      }
    }
    if (el.dataset.filter) {
      const q = el.value.trim().toLowerCase();
      const root = el.closest('.sheet,.palette');
      $$(el.dataset.filter, root).forEach((i) => (i.hidden = !!q && !i.textContent.toLowerCase().includes(q)));
      $$('.tg,.pal-g', root).forEach((g) => (g.hidden = !$$(el.dataset.filter, g).some((i) => !i.hidden)));
      $$('.tg-rule', root).forEach((r) => (r.hidden = !!q));
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && S.scene !== 'live' && S.scene !== 'components' && S.scene !== 'empty') return set({ scene: 'live' });
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      return set({ scene: 'palette' });
    }
    if (S.scene === 'palette' && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      const rows = $$('.pal-row', dev).filter((r) => !r.hidden);
      const i = rows.findIndex((r) => r.classList.contains('is-selected'));
      const n = rows[(i + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length];
      rows.forEach((r) => {
        r.classList.toggle('is-selected', r === n);
        r.setAttribute('aria-selected', r === n);
      });
      n.scrollIntoView({ block: 'nearest' });
    }
  });

  /* ---------- the viewer bar ---------- */
  $('#vtabs').innerHTML = LX.SCENES.map(([id, n]) => `<button data-scene="${id}">${n}</button>`).join('');
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-dev],[data-theme-btn],[data-status-btn],[data-scene],#v-eco,#v-touch');
    if (!b || dev.contains(b)) return;
    if (b.dataset.dev) set({ device: b.dataset.dev });
    else if (b.dataset.themeBtn) set({ theme: b.dataset.themeBtn });
    else if (b.dataset.statusBtn) set({ status: b.dataset.statusBtn });
    else if (b.dataset.scene) set({ scene: b.dataset.scene });
    else if (b.id === 'v-eco') set({ eco: !S.eco });
    else set({ touch: !S.touch });
  });

  window.addEventListener('hashchange', () => {
    if (fmt() === location.hash) return;
    parse();
    apply();
  });
  new ResizeObserver(fit).observe(stage);

  parse();
  apply();
})();
