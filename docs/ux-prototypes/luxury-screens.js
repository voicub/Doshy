/* Atelier reference screens, part 1: the live shell and the sheets that open over it. Each screen is a function (device) -> html. */
(() => {
  const { ic, MODES, ROOMS, TOOLS, OVERLAYS, EVENTS, STATS_ROWS, NOTICES, sw, rng, sec, head } = LX;
  const GO = { live: 'live', tools: 'tools', stats: 'panel' };
  const MORE = ['scenes', 'climate', 'energy', 'stats'];

  const cell = (cls, label, value, extra = '') =>
    `<div class="g-cell ${cls}"><span class="eyebrow">${label}</span><span class="g-val">${value}${extra}</span></div>`;
  const num = (v, unit = '') =>
    `<span class="numeral is-sm"><span class="numeral-value">${v}</span>${unit ? `<span class="numeral-unit">${unit}</span>` : ''}</span>`;

  const brandBox = () => `<div class="brandbox plate is-float">
    <svg class="mark" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.5"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/></svg>
    <span class="brand">Doshy</span>
    <button class="plan-switch" aria-label="Plan: Home">Home ${ic('chev', 'i-sm')}</button>
    <span class="dot ok conn" title="Connected to Home Assistant"></span></div>`;

  const glance = (bell) => `<section class="glance plate is-float" aria-label="At a glance">
    <div class="g-values">
      ${cell('g-clock', 'Time', num('23:47'))}
      ${cell('g-lights', 'Lights', `<span class="numeral is-sm"><span class="numeral-value">0</span><span class="g-of">/13</span></span>`)}
      <div class="g-cell g-climate"><span class="eyebrow"><span class="l-cl">Climate</span><span class="l-heat">Heating</span></span>
        <span class="g-val"><span class="numeral is-sm"><span class="numeral-value">18.0</span><span class="g-arrow">&gt;</span><span class="numeral-value">20.0</span></span>
        <span class="g-state">${ic('flame', 'i-sm')}<span class="eyebrow">Heating</span></span></span></div>
      ${cell('g-out', 'Outside', num('21', '&deg;C'))}
      ${cell('g-power', 'Power', num('1.4', 'kW'))}
    </div>
    <div class="g-actions">
      <button class="icon-btn" aria-label="Calendar">${ic('calendar')}</button>
      <button class="icon-btn has-badge${bell ? ' is-on' : ''}" data-go="notices" aria-label="Notices, 4">${ic('bell')}<span class="badge">4</span></button>
      <button class="scene-btn" aria-label="Scene">${ic('sun')}<span class="sb-l">Scene</span>${ic('chev', 'i-sm sb-c')}</button>
    </div></section>`;

  const rooms = () => `<nav class="rooms plate is-float" aria-label="Rooms">
    <div class="rooms-h"><span class="eyebrow">Rooms</span><span class="numeral is-sm">06</span></div>
    ${ROOMS.map(
      ([n, on, t]) => `<button class="room"><span class="r-name">${n}</span>
        <span class="r-ticks" aria-hidden="true">${Array.from({ length: t }, (_, i) => `<i${i < on ? ' class="on"' : ''}></i>`).join('')}</span>
        <span class="r-count">${on}/${t}</span></button>`,
    ).join('')}</nav>`;

  const modeBar = (active) => `<nav class="modebar plate is-float" aria-label="Modes">${MODES.map(([id, label, icon]) => {
    const sep = id === 'scenes' ? '<i class="sep m-more"></i>' : id === 'tools' ? '<i class="sep"></i>' : '';
    const go = GO[id] ? ` data-go="${GO[id]}"` : '';
    return `${sep}<button class="mode${MORE.includes(id) ? ' m-more' : ''}${id === active ? ' is-active' : ''}"${go}${id === active ? ' aria-current="true"' : ''}>${ic(icon)}<span>${label}</span></button>`;
  }).join('')}<kbd class="kbd cmdk" data-go="palette">Cmd K</kbd></nav>`;

  const compass = () => `<div class="compass plate is-float" role="img" aria-label="Compass, north is up">
    <svg viewBox="0 0 64 64"><circle class="c-ring" cx="32" cy="35" r="20"/>
      <path class="c-tick" d="M52 35h5M7 35h5M32 55v4"/>
      <path class="c-n" d="M32 21 35.500 35h-7z"/><path class="c-s" d="M32 49 28.500 35h7z"/><circle class="c-hub" cx="32" cy="35" r="1.600"/>
      </svg><span class="c-l">N</span></div>`;

  LX.live = (o = {}) => `<div class="hud">
    <div class="topbar">${brandBox()}${glance(o.bell)}</div>
    ${rooms()}
    <button class="pill plate is-float layers-pill${o.layers ? ' is-on' : ''}" data-go="layers">${ic('layers')}<span>Layers</span></button>
    ${compass()}${modeBar(o.mode || 'live')}</div>`;

  const app = (dev, o, overlay = '') =>
    `<div class="app"><div class="bg" style="background-image:url(${LX.BG[dev]})"></div>${LX.live(o)}${overlay}</div>`;
  const scrim = (cls = 'sheet-scrim') => `<div class="scrim ${cls}" data-go="live"></div>`;

  /* ---------- Tools sheet ---------- */
  const tile = (n, icon, pinned) =>
    `<button class="tile${pinned ? ' is-pinned' : ''}">${ic(icon, 'i-lg')}<span>${n}</span></button>`;

  const toolsSheet = () => `<section class="sheet sheet-tools plate is-float is-raised rise-in" role="dialog" aria-label="Tools">
    <i class="grab"></i>${head('Library', 'Tools')}
    <div class="sheet-b">
      <label class="search">${ic('search')}<input type="search" placeholder="Search tools and settings" aria-label="Search tools and settings" data-filter=".tile" /><kbd class="kbd">/</kbd></label>
      <div class="tool-groups">${TOOLS.map(
        ([g, items], gi) => `<div class="tg">${sec(g, gi === 0 ? '4 of 4' : '')}
          <div class="tiles${gi === 0 ? ' is-pin' : ''}">${items.map(([n, i]) => tile(n, i, gi === 0)).join('')}</div></div>
          ${gi === 0 ? '<div class="rule tg-rule"><i class="rule-orn"></i></div>' : ''}`,
      ).join('')}</div>
    </div></section>`;

  /* ---------- Layers sheet ---------- */
  const layersSheet = () => `<section class="sheet sheet-layers plate is-float is-raised rise-in" role="dialog" aria-label="Layers">
    <i class="grab"></i>${head('View', 'Layers')}
    <div class="tabs" role="tablist"><button class="tab is-active" role="tab" data-tab="overlay" aria-selected="true">Overlay</button><button class="tab" role="tab" data-tab="time" aria-selected="false">Time</button><button class="tab" role="tab" data-tab="events" aria-selected="false">Events</button></div>
    <div class="tab-pane sheet-b" data-pane="overlay">${OVERLAYS.map(
      ([g, items]) => `${sec(g)}${items.map(([n, on]) => `<div class="row"><span class="row-n">${n}</span>${sw(n, on)}</div>`).join('')}`,
    ).join('')}</div>
    <div class="tab-pane sheet-b" data-pane="time" hidden>
      ${sec('Time of day')}
      <div class="time-read"><span class="numeral is-lg" id="time-out"><span class="numeral-value">17:04</span></span><span class="eyebrow">Saturday 19 December</span></div>
      <input class="rng is-time" type="range" min="0" max="1439" value="1024" aria-label="Time of day" data-fmt="time" style="--p:71%" />
      <div class="rng-ticks" aria-hidden="true"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div>
      <div class="seg wide" role="group" aria-label="Jump to">
        <button aria-pressed="false">Sunrise</button><button aria-pressed="false">Noon</button><button aria-pressed="true">Now</button><button aria-pressed="false">Sunset</button></div>
      ${sec('Sky')}
      <div class="row"><span class="row-n">Follow the sun</span>${sw('Follow the sun', 1)}</div>
      <div class="row"><span class="row-n">Cast shadows</span>${sw('Cast shadows', 1)}</div>
    </div>
    <div class="tab-pane sheet-b" data-pane="events" hidden>
      ${sec('Today', `${EVENTS.length} events`)}
      <ol class="events">${EVENTS.map(([t, e]) => `<li><span class="numeral is-ev">${t}</span><i class="ev-dot"></i><span>${e}</span></li>`).join('')}</ol>
    </div>
    <footer class="sheet-f" data-for="overlay">
      <div class="f-row"><span class="eyebrow">Show as</span><div class="seg" role="group" aria-label="Show as"><button aria-pressed="true">Heat map</button><button aria-pressed="false">Values</button><button aria-pressed="false">Both</button></div></div>
      ${rng('r-str', 'Strength', 0, 100, 60, '%')}
    </footer></section>`;

  /* ---------- Panel: Statistics ---------- */
  const CH = { desktop: [400, 150], pi: [296, 124], phone: [358, 150] };
  const smooth = (pts) =>
    pts.map((p, i) => {
      if (!i) return `M${p[0]} ${p[1]}`;
      const a = pts[i - 1], b = pts[i + 1] || p, z = pts[i - 2] || a;
      const c1 = [a[0] + (p[0] - z[0]) / 6, a[1] + (p[1] - z[1]) / 6];
      const c2 = [p[0] - (b[0] - a[0]) / 6, p[1] - (b[1] - a[1]) / 6];
      return `C${c1.map((n) => n.toFixed(1))} ${c2.map((n) => n.toFixed(1))} ${p[0]} ${p[1]}`;
    }).join(' ');

  const chart = (dev) => {
    const [w, h] = CH[dev], pad = { l: 30, r: 6, t: 10, b: 22 };
    const iw = w - pad.l - pad.r, ih = h - pad.t - pad.b, max = 4;
    const d = [0.4, 0.35, 0.3, 0.28, 0.3, 0.5, 1.1, 1.8, 1.5, 1.2, 1.0, 1.1, 1.4, 1.2, 1.0, 0.9, 1.3, 1.9, 2.6, 3.1, 2.4, 1.6, 1.0, 0.7];
    const x = (i) => pad.l + (iw * i) / (d.length - 1), y = (v) => pad.t + ih * (1 - v / max);
    const pts = d.map((v, i) => [x(i), y(v)]);
    const line = smooth(pts), base = pad.t + ih;
    const grid = [0, 1, 2, 3, 4].map((v) => `<line class="ch-grid" x1="${pad.l}" x2="${w - pad.r}" y1="${y(v)}" y2="${y(v)}"/><text class="ch-t" x="${pad.l - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('');
    const xl = [0, 6, 12, 18, 23].map((i) => `<text class="ch-t" x="${x(i)}" y="${h - 4}" text-anchor="${i === 0 ? 'start' : i === 23 ? 'end' : 'middle'}">${String(i === 23 ? 24 : i).padStart(2, '0')}</text>`).join('');
    const px = x(19), py = y(3.1), tw = 96, tx = Math.min(px - tw / 2, w - pad.r - tw);
    return `<svg class="chart" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Power today, peak 3.1 kilowatts at 19:00">
      <defs><linearGradient id="ch-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="ch-s1"/><stop offset="1" class="ch-s2"/></linearGradient></defs>
      ${grid}${xl}
      <path class="ch-area" d="${line} L${x(23)} ${base} L${x(0)} ${base}Z"/>
      <path class="ch-line" d="${line}"/>
      <line class="ch-drop" x1="${px}" x2="${px}" y1="${py}" y2="${base}"/>
      <circle class="ch-pt" cx="${px}" cy="${py}" r="3.5"/>
      <rect class="ch-tag" x="${tx}" y="${py - 32}" width="${tw}" height="22" rx="2"/><text class="ch-tt" x="${tx + tw / 2}" y="${py - 17}" text-anchor="middle">19:00  3.1 kW</text></svg>`;
  };

  const panelSheet = (dev) => `<section class="sheet sheet-panel plate is-float is-raised has-ticks rise-in" role="dialog" aria-label="Statistics">
    <i class="grab"></i>${head('Statistics', 'Energy')}
    <div class="rule is-double"></div>
    <div class="sheet-b panel-cols">
      <div class="panel-l">
        <div class="panel-top">
          <div><p class="eyebrow">Used today</p><span class="numeral is-lg"><span class="numeral-value">28.9</span><span class="numeral-unit">kWh</span></span></div>
          <div class="seg" role="group" aria-label="Period"><button aria-pressed="true">Day</button><button aria-pressed="false">Week</button><button aria-pressed="false">Month</button><button aria-pressed="false">Year</button></div>
        </div>
        <div class="chart-wrap">${chart(dev)}<span class="eyebrow ch-u">kW</span></div>
      </div>
      <div class="panel-r">${sec('By circuit', `${STATS_ROWS.length} circuits`)}
        <ul class="lrows">${STATS_ROWS.map(
          ([n, a, v, u, tone, st]) => `<li class="lrow"><span class="l-n"><b>${n}</b><span class="l-a">${a}</span></span>
            <span class="numeral is-row"><span class="numeral-value">${v}</span><span class="numeral-unit">${u}</span></span>
            <span class="stat ${tone}"><i class="dot"></i>${st}</span></li>`,
        ).join('')}</ul></div>
    </div></section>`;

  /* ---------- Command palette ---------- */
  const PAL = [
    ['Tools', [['climate', 'Climate', 'Heating and cooling', 'G C', 1], ['energy', 'Energy', 'Power and cost', 'G E'], ['stats', 'Statistics', 'History and charts', 'G S']]],
    ['Scenes', [['scenes', 'Evening', 'Warm lights, blinds down'], ['scenes', 'Cinema', 'Dim the living room'], ['scenes', 'Away', 'Lights off, heating low']]],
    ['Theme', [['palette', 'Atelier', 'Dark, brass', '', 0, 'Current'], ['palette', 'Atelier Light', 'Vellum and ink'], ['palette', 'Daylight', 'Bright, blue']]],
  ];
  const palette = () => `<section class="palette plate is-float is-raised rise-in" role="dialog" aria-label="Command palette">
    <div class="pal-in">${ic('search')}<div class="pal-field"><input type="text" placeholder="Search tools, scenes and settings" aria-label="Search" data-filter=".pal-row" /></div><kbd class="kbd">Esc</kbd></div>
    <div class="pal-list" role="listbox">${PAL.map(
      ([g, rows]) => `<div class="pal-g">${sec(g)}${rows.map(
        ([i, n, d, k, sel, cur]) => `<div class="pal-row${sel ? ' is-selected' : ''}" role="option" aria-selected="${sel ? 'true' : 'false'}">${ic(i)}<span class="pal-n">${n}</span><span class="pal-d">${d}</span>${cur ? `<span class="chip">${cur}</span>` : ''}${k ? `<span class="pal-k">${k.split(' ').map((c) => `<kbd class="kbd">${c}</kbd>`).join('')}</span>` : ''}</div>`,
      ).join('')}</div>`,
    ).join('')}</div>
    <footer class="pal-foot"><span><kbd class="kbd">&uarr;</kbd><kbd class="kbd">&darr;</kbd> Move</span><span><kbd class="kbd">Enter</kbd> Open</span><span><kbd class="kbd">Esc</kbd> Close</span></footer></section>`;

  /* ---------- Notices tray ---------- */
  const trayItem = (n) => `<article class="note is-${n.tone}">
    <span class="note-i">${ic(n.icon)}</span>
    <div class="note-b"><p class="eyebrow note-k"><span class="note-kind">${n.kind}</span><span>${n.time}</span></p>
      <h3 class="note-t">${n.title}</h3><p class="note-p">${n.text}</p>
      ${n.actions.length ? `<div class="note-a">${n.actions.map(([l, c]) => `<button class="btn ${c}">${l}</button>`).join('')}</div>` : ''}</div>
    <button class="icon-btn note-x" aria-label="Dismiss: ${n.title}">${ic('close')}</button></article>`;

  const tray = () => `<section class="sheet sheet-tray plate is-float is-raised rise-in" role="dialog" aria-label="Notices">
    <i class="grab"></i>${head('Inbox', 'Notices')}
    <div class="tray-bar"><span class="eyebrow">${NOTICES.length} active</span><button class="btn ghost">Clear all</button></div>
    <div class="sheet-b notes">${NOTICES.map(trayItem).join('')}</div></section>`;

  Object.assign(LX.screens, {
    live: (dev) => app(dev, {}),
    tools: (dev) => app(dev, { mode: 'tools' }, scrim() + toolsSheet()),
    layers: (dev) => app(dev, { layers: true }, scrim() + layersSheet()),
    panel: (dev) => app(dev, { mode: 'stats' }, scrim() + panelSheet(dev)),
    palette: (dev) => app(dev, {}, scrim('modal-scrim') + palette()),
    notices: (dev) => app(dev, { bell: true }, scrim() + tray()),
  });
  LX.app = app;
  LX.scrim = scrim;
})();
