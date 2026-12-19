/* Atelier reference screens, part 2: the Settings dialog, the empty state and the error state. */
(() => {
  const { ic, THEMES, ACCENTS, scheme, sw, rng, sec, head } = LX;
  const PANES = [
    ['appearance', 'Appearance', 'palette'],
    ['display', 'Display', 'monitor'],
    ['graphics', 'Graphics', 'live'],
    ['data', 'Data', 'db'],
  ];
  const STATUS = [
    ['default', 'Default', 'Green, amber, red'],
    ['redgreen', 'Red-green safe', 'Blue, yellow, pink'],
    ['blueyellow', 'Blue-yellow safe', 'Green, peach, red'],
  ];

  const themeTile = ([id, label, sch], cur) => `<button class="theme-tile${id === cur ? ' is-on' : ''}" role="radio" aria-checked="${id === cur}" data-set-theme="${id}">
    <span class="tt-prev" data-theme="${id}" data-scheme="${sch}"><i class="p-bar"></i><i class="p-plate"><b></b><b></b></i><i class="p-acc"></i><i class="p-data"></i></span>
    <span class="tt-n">${label}${id.startsWith('atelier') ? '<span class="chip is-new">New</span>' : ''}</span><span class="tt-s eyebrow">${sch}</span>
    ${id === cur ? ic('check', 'tt-c') : ''}</button>`;

  const statusOpt = ([id, n, d], s) => `<button class="sopt${id === s.status ? ' is-on' : ''}" role="radio" aria-checked="${id === s.status}" data-set-status="${id}">
    <span class="shapes" data-theme="${s.theme}" data-scheme="${scheme(s.theme)}"${id !== 'default' ? ` data-status="${id}"` : ''}><i class="sh circle"></i><i class="sh tri"></i><i class="sh sq"></i></span>
    <span class="so-n">${n}</span><span class="so-d">${d}</span></button>`;

  const accentOpt = ([id, n, dk, lt], s) => {
    const sw_ = dk ? ` style="--sw: rgb(${scheme(s.theme) === 'light' ? lt : dk})"` : '';
    return `<button class="acc${id === s.accent ? ' is-on' : ''}" role="radio" aria-checked="${id === s.accent}" data-set-accent="${id}"${sw_}><i></i><span>${id === 'brass' ? 'Default' : n}</span></button>`;
  };

  const panes = (s) => ({
    appearance: `${sec('Theme', '8 themes')}<div class="themes" role="radiogroup" aria-label="Theme">${THEMES.map((t) => themeTile(t, s.theme)).join('')}</div>
      ${sec('Status colours')}<div class="status-opts" role="radiogroup" aria-label="Status colours">${STATUS.map((o) => statusOpt(o, s)).join('')}</div>
      ${sec('Accent')}<div class="accents" role="radiogroup" aria-label="Accent">${ACCENTS.map((a) => accentOpt(a, s)).join('')}</div>`,
    display: `${sec('Screen')}
      <div class="row"><span class="row-n">Eco mode<small>No blur, no grain, no motion. Kinder to a Pi.</small></span><label class="switch"><input type="checkbox" role="switch" data-act="eco" aria-label="Eco mode" ${s.eco ? 'checked' : ''} /><i></i></label></div>
      <div class="row"><span class="row-n">Touch sizes<small>Targets of 44 pixels instead of 32.</small></span><label class="switch"><input type="checkbox" role="switch" data-act="touch" aria-label="Touch sizes" ${s.touch ? 'checked' : ''} /><i></i></label></div>
      <div class="row"><span class="row-n">Text size</span><div class="seg" role="group" aria-label="Text size"><button aria-pressed="false">Small</button><button aria-pressed="true">Default</button><button aria-pressed="false">Large</button></div></div>
      ${sec('Clock')}
      <div class="row"><span class="row-n">Hours</span><div class="seg" role="group" aria-label="Hours"><button aria-pressed="true">24 hour</button><button aria-pressed="false">12 hour</button></div></div>
      <div class="row"><span class="row-n">Show seconds</span>${sw('Show seconds', 0)}</div>`,
    graphics: `${sec('Quality')}
      <div class="row"><span class="row-n">Preset</span><div class="seg" role="group" aria-label="Quality"><button aria-pressed="false">Eco</button><button aria-pressed="true">Balanced</button><button aria-pressed="false">High</button></div></div>
      <div class="row"><span class="row-n">Shadows</span>${sw('Shadows', 1)}</div>
      <div class="row"><span class="row-n">Glass blur on floating panels</span>${sw('Glass blur', 1)}</div>
      ${rng('r-res', 'Resolution', 50, 100, 100, '%')}`,
    data: `${sec('Home Assistant')}
      <div class="row"><span class="row-n">Connection<small>homeassistant.local</small></span><span class="chip status ok"><i class="dot"></i>Connected</span></div>
      <div class="row"><span class="row-n">Backup<small>Last saved today at 06:00</small></span><button class="btn">Back up now</button></div>
      ${sec('Plan')}
      <div class="row"><span class="row-n">Export plan</span><button class="btn">Export</button></div>
      <div class="row"><span class="row-n">Reset this device<small>Clears local settings. The plan stays.</small></span><button class="btn danger">Reset</button></div>`,
  });

  LX.screens.settings = (dev, s) => {
    const P = panes(s);
    return LX.app(dev, {}, `${LX.scrim('modal-scrim')}<section class="dialog plate is-float is-raised has-ticks rise-in" role="dialog" aria-label="Settings">
      ${head('Preferences', 'Settings')}
      <div class="dlg-body">
        <nav class="dlg-nav" role="tablist" aria-label="Sections">${PANES.map(([id, n, i], k) => `<button class="nav-i${k ? '' : ' is-active'}" role="tab" data-pane-btn="${id}" aria-selected="${!k}">${ic(i)}<span>${n}</span></button>`).join('')}</nav>
        <div class="dlg-pane">${PANES.map(([id], k) => `<div class="pane" data-pane="${id}"${k ? ' hidden' : ''}>${P[id]}</div>`).join('')}</div>
      </div></section>`);
  };

  /* ---------- Empty and error states ---------- */
  const art = (body) => `<svg class="art" viewBox="0 0 96 96" aria-hidden="true">${body}</svg>`;
  const ART_EMPTY = art('<rect x="14" y="22" width="68" height="52" rx="2"/><path d="M14 46h30M44 22v52M44 58h38"/><path class="a" d="M62 46a8 8 0 0 1 8 8"/><circle class="a" cx="14" cy="22" r="2.5"/><circle class="a" cx="82" cy="74" r="2.5"/>');
  const ART_ERROR = art('<path d="M12 40a50 50 0 0 1 72 0M24 54a32 32 0 0 1 48 0M37 67a14 14 0 0 1 22 0"/><circle cx="48" cy="79" r="1.5"/><path class="a" d="M18 16l60 64"/>');

  LX.screens.empty = () => `<div class="app plain"><div class="states">
    <section class="state plate has-ticks rise-in">${ART_EMPTY}
      <p class="eyebrow is-accent">Plan</p><h2 class="title">No rooms drawn yet</h2>
      <p class="state-p">Begin with a wall, or bring in a floor plan. Everything you draw is kept on this device and in Home Assistant.</p>
      <button class="btn primary">Draw the first room</button></section>
    <section class="state plate has-ticks is-error rise-in" role="alert">${ART_ERROR}
      <p class="eyebrow is-bad">Connection</p><h2 class="title">Home Assistant is not answering</h2>
      <p class="state-p">Doshy keeps your plan and tries again every minute. Nothing you drew is lost.</p>
      <button class="btn primary">Try again</button><p class="state-n">Last answer 4 minutes ago</p></section>
  </div></div>`;
})();
