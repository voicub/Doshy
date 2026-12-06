/*
 * Doshy UX prototype: behaviour. Static and dependency free; opens from disk. It is a DIRECTION to judge, not the app:
 * the numbers are the fixture of docs/ux-audit.md, nothing here talks to Home Assistant.
 */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) =>
    String(s).replace(
      /[&<>"]/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
    );

  /* ---------- icons: simple strokes, stand-ins for Phosphor ---------- */
  const P = {
    live: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>',
    plan: '<rect x="4" y="4" width="16" height="16" rx="1"/><path d="M4 10h16M10 4v16"/>',
    furniture:
      '<path d="M5 11V8a2 2 0 012-2h10a2 2 0 012 2v3"/><path d="M3 13a2 2 0 014 0v2h10v-2a2 2 0 014 0v4H3z"/><path d="M5 19v1M19 19v1"/>',
    link: '<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/>',
    tools:
      '<rect x="4" y="4" width="6.5" height="6.5" rx="1"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1"/>',
    layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>',
    bolt: '<path d="M13 2L5 14h6l-1 8 8-12h-6z"/>',
    thermo: '<path d="M10 14V5a2 2 0 014 0v9a4 4 0 11-4 0z"/>',
    sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>',
    bell: '<path d="M6 16v-5a6 6 0 0112 0v5l2 2H4z"/><path d="M10 21h4"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    down: '<path d="M6 9l6 6 6-6"/>',
    home: '<path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-6h4v6"/>',
    chart: '<path d="M4 19V5M4 19h16"/><path d="M7 15l4-4 3 3 5-6"/>',
    media: '<path d="M6 19V9M11 19V5M16 19v-7M21 19V8" transform="translate(-1 0)"/>',
    tv: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8"/>',
    cal: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0012 3z"/>',
    heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z"/>',
    twin: '<circle cx="8" cy="12" r="4"/><circle cx="16" cy="12" r="4"/>',
    wrench: '<path d="M14 6a4 4 0 005 5l-9 9a2.1 2.1 0 01-3-3z"/><path d="M14 6l3-3"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 20c1-4 4-6 8-6s7 2 8 6"/>',
    walk: '<circle cx="13" cy="4.5" r="1.8"/><path d="M10 21l2-6-2-3 1-5 4 3 3 1M12 15l3 6M9 9l-3 3"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
    pin: '<path d="M12 21s7-6 7-11a7 7 0 10-14 0c0 5 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    share:
      '<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.2 11l7.6-4M8.2 13l7.6 4"/>',
    db: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3"/>',
    sliders:
      '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
    phone: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>',
    key: '<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7 11h.01M11 11h.01M15 11h.01M8 14h8"/>',
    house: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>',
    wall: '<path d="M4 20L20 4"/><circle cx="4" cy="20" r="1.5"/><circle cx="20" cy="4" r="1.5"/>',
    room: '<rect x="4" y="5" width="16" height="14" rx="1"/>',
    door: '<path d="M7 21V4h10v17M5 21h14"/><path d="M14 12h.01"/>',
    window: '<rect x="5" y="4" width="14" height="16" rx="1"/><path d="M12 4v16M5 12h14"/>',
    paint: '<path d="M5 15l8-8 5 5-8 8H5z"/><path d="M16 5l3 3"/>',
    tree: '<path d="M12 21v-6M12 15a6 6 0 10-6-6c0 3 2 6 6 6z"/>',
    ruler: '<rect x="3" y="9" width="18" height="6" rx="1"/><path d="M7 9v3M11 9v3M15 9v3"/>',
    note: '<path d="M5 4h14v12l-4 4H5z"/><path d="M15 20v-4h4"/>',
    pipe: '<path d="M4 8h9a3 3 0 013 3v8"/>',
    wifi: '<path d="M3 9a14 14 0 0118 0M6 12.5a9 9 0 0112 0M9 16a4.5 4.5 0 016 0"/><circle cx="12" cy="19" r=".8"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>',
    redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 000 12h3"/>',
    more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
    select: '<path d="M5 4l13 7-6 2-2 6z"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="1"/><path d="M4 16V5a1 1 0 011-1h11"/>',
    rotate: '<path d="M20 11a8 8 0 10-2.3 5.7"/><path d="M20 4v7h-7"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="1"/><path d="M8 11V8a4 4 0 018 0v3"/>',
    trash: '<path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13"/>',
    alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/>',
    drop: '<path d="M12 3s6 6.5 6 11a6 6 0 01-12 0c0-4.5 6-11 6-11z"/>',
    dot: '<circle cx="12" cy="12" r="2"/>',
  };
  const ic = (n, s = 20) =>
    `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || P.dot}</svg>`;

  /* ---------- fixture ---------- */
  const ROOMS = [
    {
      id: 'living',
      name: 'Living & kitchen',
      t: 22.4,
      lights: [
        ['Kitchen light', 1],
        ['Livingroom light', 1],
      ],
    },
    {
      id: 'hall',
      name: 'Hall',
      t: 21.4,
      lights: [
        ['Hall light', 0],
        ['Rack light', 1],
      ],
    },
    {
      id: 'office',
      name: 'Office',
      t: 23.1,
      lights: [
        ['Office desk light', 1],
        ['Office mini desk', 0],
        ['Sofa lamp 1', 1],
        ['Sofa lamp 2', 1],
        ['Sofa lamp 3', 0],
        ['Office light', 1],
      ],
    },
    { id: 'bedroom', name: 'Bedroom', t: 20.6, lights: [['Bedroom light', 0]] },
    { id: 'bathroom', name: 'Bathroom', t: 24.2, lights: [['Bathroom switch', 0]] },
    { id: 'patio', name: 'Patio', t: null, lights: [['Patio light', 0]] },
  ];
  const TOOLS = [
    [
      'Home',
      [
        ['climate', 'Climate', 'thermo'],
        ['energy', 'Energy', 'bolt'],
        ['stats', 'Statistics', 'chart'],
        ['media', 'Media', 'media'],
        ['tv', 'TV', 'tv'],
        ['calendar', 'Calendar', 'cal'],
        ['inbox', 'Notifications', 'bell'],
      ],
    ],
    [
      'Control',
      [
        ['scenes', 'Scenes', 'sparkle'],
        ['entities', 'Entities', 'list'],
        ['routines', 'Routines', 'clock'],
        ['advisor', 'Advisor', 'bulb'],
      ],
    ],
    [
      'Insight',
      [
        ['health', 'Home health', 'heart'],
        ['twin', 'Twin health', 'twin'],
        ['maint', 'Maintenance', 'wrench'],
        ['who', 'Who is where', 'user'],
      ],
    ],
    [
      'Explore',
      [
        ['walk', 'Walk through', 'walk'],
        ['sun', 'Sunlight', 'sun'],
        ['sky', 'Night sky', 'star'],
        ['map', 'Map', 'pin'],
      ],
    ],
    [
      'Manage',
      [
        ['plans', 'Plans', 'layers'],
        ['mobile', 'Mobile dashboards', 'phone'],
        ['data', 'Data and backups', 'db'],
        ['share', 'Share', 'share'],
        ['gfx', 'Graphics', 'sliders'],
        ['display', 'Display', 'sun'],
        ['homes', 'Homes', 'house'],
        ['keys', 'Shortcuts', 'key'],
      ],
    ],
  ];
  const TOOL = {};
  TOOLS.forEach(([g, l]) =>
    l.forEach(([id, name, icon]) => (TOOL[id] = { id, name, icon, group: g })),
  );
  const OVERLAYS = [
    [
      'Climate',
      [
        ['heat', 'Temperature'],
        ['hum', 'Humidity'],
        ['co2', 'CO2'],
        ['light', 'Light'],
      ],
    ],
    ['People', [['presence', 'Presence']]],
    [
      'Energy and utilities',
      [
        ['power', 'Power'],
        ['circuits', 'Circuits'],
        ['water', 'Water and pipes'],
        ['net', 'Network and Wi-Fi'],
      ],
    ],
    [
      'Analysis',
      [
        ['over', 'Overheating'],
        ['leak', 'Heat leaks'],
      ],
    ],
  ];
  const OVERLAY_NAME = {};
  OVERLAYS.forEach(([, l]) => l.forEach(([id, n]) => (OVERLAY_NAME[id] = n)));
  const TINT = {
    heat: 'radial-gradient(circle at 58% 52%, #ff6a3d 0, transparent 38%), radial-gradient(circle at 34% 60%, #ffd24a 0, transparent 30%)',
    hum: 'radial-gradient(circle at 60% 50%, #4aa3ff 0, transparent 40%)',
    co2: 'radial-gradient(circle at 45% 55%, #4fe3a1 0, transparent 34%)',
    light: 'radial-gradient(circle at 50% 50%, #ffe39a 0, transparent 40%)',
    presence:
      'radial-gradient(circle at 42% 58%, #4fe3a1 0, transparent 22%), radial-gradient(circle at 63% 45%, #4fe3a1 0, transparent 16%)',
    power: 'radial-gradient(circle at 66% 50%, #ffd24a 0, transparent 30%)',
    circuits: 'radial-gradient(circle at 50% 55%, #9fd4ff 0, transparent 36%)',
    water: 'radial-gradient(circle at 62% 42%, #4aa3ff 0, transparent 26%)',
    net: 'radial-gradient(circle at 48% 52%, #b69cff 0, transparent 44%)',
    over: 'radial-gradient(circle at 36% 48%, #ff6a3d 0, transparent 34%)',
    leak: 'radial-gradient(circle at 30% 62%, #ff6a3d 0, transparent 22%)',
  };
  const EVENTS = [
    '17:04  Office window opened',
    '17:02  Entry door opened',
    '16:58  Kitchen motion',
    '16:40  Heating on (flat thermostat)',
    '15:12  Washing machine finished',
  ];
  const GROUPS = {
    plan: [
      { id: 'select', name: 'Select', icon: 'select', items: [['Select', 'select']] },
      {
        id: 'build',
        name: 'Build',
        icon: 'wall',
        items: [
          ['Wall', 'wall'],
          ['Room', 'room'],
          ['Door', 'door'],
          ['Window', 'window'],
          ['Pillar', 'dot'],
          ['Stairs opening', 'list'],
        ],
      },
      {
        id: 'surf',
        name: 'Surfaces',
        icon: 'paint',
        items: [
          ['Paint', 'paint'],
          ['Garden', 'tree'],
          ['Garden lines', 'pipe'],
        ],
      },
      {
        id: 'measure',
        name: 'Measure',
        icon: 'ruler',
        items: [
          ['Ruler', 'ruler'],
          ['Notes', 'note'],
        ],
      },
      {
        id: 'sys',
        name: 'Systems',
        icon: 'pipe',
        items: [
          ['Pipes', 'pipe'],
          ['Circuits', 'bolt'],
          ['Wi-Fi survey', 'wifi'],
        ],
      },
    ],
    furniture: [
      {
        id: 'select',
        name: 'Select',
        icon: 'select',
        items: [
          ['Select and move', 'select'],
          ['Pick through', 'layers'],
        ],
      },
      { id: 'catalog', name: 'Catalog', icon: 'furniture', panel: 'catalog', items: [] },
      { id: 'paint', name: 'Paint', icon: 'paint', items: [['Paint', 'paint']] },
      {
        id: 'edit',
        name: 'Edit',
        icon: 'copy',
        items: [
          ['Duplicate', 'copy'],
          ['Rotate 90', 'rotate'],
          ['Lock', 'lock'],
          ['Delete', 'trash'],
        ],
      },
    ],
    link: [
      { id: 'ent', name: 'Entities', icon: 'list', panel: 'entities', items: [] },
      { id: 'areas', name: 'Areas', icon: 'map', items: [['Map areas to rooms', 'pin']] },
      { id: 'sync', name: 'Sync', icon: 'link', items: [['Sync from Home Assistant', 'link']] },
      { id: 'en', name: 'Energy', icon: 'bolt', items: [['Connect energy', 'bolt']] },
    ],
  };
  const PLAN_MENU = [
    'Building and levels',
    'Surroundings',
    'Sunlight in a room',
    'Trace a picture',
    'Sync from Home Assistant',
    'Templates',
    'Export plan',
    'Import plan',
    'Reset to starter',
  ];
  const HINT = {
    live: '',
    plan: 'Tap to select. Drag a wall or door to move it.',
    furniture: 'Tap a piece to select it. Drag the empty floor to look around.',
    link: 'Tap a piece, a room floor, a door or a window to link it.',
  };
  const MODES = [
    ['live', 'Live', 'live'],
    ['plan', 'Plan', 'plan'],
    ['furniture', 'Furniture', 'furniture'],
    ['link', 'Link', 'link'],
  ];
  const DEFAULT_PINS = {
    phone: ['scenes', 'climate', 'energy'],
    pi: ['scenes', 'climate'],
    desktop: ['scenes', 'climate', 'energy', 'stats'],
  };
  const MAX_PINS = { phone: 4, pi: 4, desktop: 6 };
  const NOTICES = () => [
    {
      id: 'win',
      level: 'warn',
      icon: 'alert',
      text: 'Window open: Office, 17 min',
      actions: ['Snooze 10 min', 'Acknowledge'],
    },
    {
      id: 'twin',
      level: 'info',
      icon: 'twin',
      text: 'Twin health 99: one device has no area',
      actions: ['Details'],
    },
    { id: 'upd', level: 'info', icon: 'bell', text: 'Update available', actions: ['Details'] },
  ];
  const IMG = {
    bg: { phone: 'shots/bg-phone.webp', pi: 'shots/bg-pi.webp', desktop: 'shots/bg-desktop.webp' },
    today: {
      phone: 'shots/phone-live.webp',
      pi: 'shots/pi-live-alert.webp',
      desktop: 'shots/desktop-live.webp',
    },
  };
  const THEMES = ['neon', 'daylight', 'contrast'];

  /* ---------- state ---------- */
  const fresh = (device) => ({
    device,
    mode: 'live',
    theme: $('#screen')?.dataset.theme || 'neon',
    today: false,
    panel: null,
    detent: 'half',
    room: null,
    layer: 'none',
    layerTab: 'overlay',
    time: 100,
    pins: DEFAULT_PINS[device].slice(),
    toolQ: '',
    palette: false,
    palQ: '',
    palSel: 0,
    sceneOpen: false,
    flyout: null,
    notices: NOTICES(),
    trayOpen: false,
    toast: null,
    active: {},
    lights: ROOMS.map((r) => r.lights.map((l) => l[1])),
    mapped: 25,
  });
  let S = fresh('phone');
  const screen = $('#screen');
  const lightsOn = () => S.lights.flat().filter(Boolean).length;
  const lightsAll = () => S.lights.flat().length;
  const roomOn = (i) => S.lights[i].filter(Boolean).length;
  const isCoarse = () => S.device !== 'desktop';

  /* ---------- pieces ---------- */
  const cell = (k, v, cls = '') =>
    `<span class="cell ${cls}"><span class="k">${k}</span><span class="v">${v}</span></span>`;
  const bell = () =>
    `<button class="hit" data-act="inbox" aria-label="Notifications, ${S.notices.length}">${ic('bell')}${S.notices.length ? `<span class="badge">${S.notices.length}</span>` : ''}</button>`;

  function strip() {
    const d = S.device;
    const open = S.notices.some((n) => n.id === 'win') ? cell('Open', 1, 'warn') : '';
    if (d === 'phone')
      return `<div class="strip surf" role="region" aria-label="Glance"><span class="dot"></span><span class="num" style="font-size:16px;margin:0 6px">17:20</span><span class="grow"></span>${cell('Lights', `${lightsOn()}/${lightsAll()}`)}${open}<span class="grow"></span>${bell()}</div>`;
    if (d === 'pi')
      return `<div class="strip surf" role="region" aria-label="Glance"><span class="dot"></span><span class="num" style="font-size:16px;margin:0 8px">17:20</span><button class="homebtn" data-act="noop">Home ${ic('down', 14)}</button>${cell('Lights', `${lightsOn()}/${lightsAll()}`)}${open}${cell('Climate', '21.4')}<span class="grow"></span>${bell()}<button class="hit" data-act="scene" aria-label="Scene options">${ic('sun')}<span style="font-size:12px">Scene</span></button></div>`;
    return `<div class="brand scenebg"><span class="dot"></span><b>DOSHY</b><button class="homebtn" data-act="noop">Home ${ic('down', 14)}</button></div>
      <div class="strip surf brk" role="region" aria-label="Glance">${cell('Lights', `${lightsOn()}/${lightsAll()}`)}${open}<span class="sep"></span>${cell('Climate', '21.4 > 22.0')}<span class="sep"></span>${cell('Outside', '9 C')}<span class="sep"></span>${cell('Power', '-- W')}<span class="sep"></span>${bell()}<button class="hit" data-act="scene">${ic('sun')}<span style="font-size:12px">Scene</span>${ic('down', 14)}</button></div>`;
  }

  function rail() {
    if (S.mode !== 'live') return tools();
    const rows = ROOMS.map(
      (r, i) =>
        `<button class="room ${S.room === r.id ? 'active' : ''}" data-act="room" data-id="${r.id}" aria-label="Enter ${esc(r.name)}, ${roomOn(i)} of ${r.lights.length} lights on${r.t ? ', ' + r.t + ' C' : ''}"><span class="n">${esc(r.name)}</span><span class="t">${r.t ? r.t.toFixed(1) + ' C' : 'no sensor'}</span><span class="l">${roomOn(i)}/${r.lights.length}</span></button>`,
    ).join('');
    return `<nav class="rail ${S.device === 'phone' ? '' : 'scenebg'}" aria-label="Rooms">${rows}</nav>`;
  }

  function tools() {
    const gs = GROUPS[S.mode] || [];
    const g = gs
      .map(
        (x) =>
          `<button class="tg" data-act="group" data-id="${x.id}" aria-pressed="${S.active[S.mode] === x.id || (S.panel === x.panel && !!x.panel)}" aria-label="${x.name}">${ic(x.icon, 22)}<span>${x.name}</span>${x.items.length > 1 ? '<i class="chev"></i>' : ''}</button>`,
      )
      .join('');
    const ur = `<button class="tg" data-act="toast" data-msg="Undone" aria-label="Undo">${ic('undo', 22)}<span>Undo</span></button><button class="tg" data-act="toast" data-msg="Redone" aria-label="Redo">${ic('redo', 22)}<span>Redo</span></button>`;
    const menu =
      S.mode === 'plan'
        ? `<button class="tg" data-act="planmenu" aria-label="Plan menu">${ic('more', 22)}<span>Plan</span></button>`
        : '';
    return `<div class="tools surf ${S.device === 'desktop' ? 'brk' : ''}" role="toolbar" aria-label="${S.mode} tools">${g}${ur}${menu}</div>`;
  }

  function bar() {
    const modes = MODES.map(
      ([id, name, icon]) =>
        `<button class="bi" data-act="mode" data-id="${id}" aria-current="${S.mode === id}" aria-label="${name}">${ic(icon, S.device === 'phone' ? 24 : 20)}<span>${name}</span></button>`,
    ).join('');
    const pins =
      S.device === 'phone'
        ? ''
        : `<span class="vsep"></span>` +
          S.pins
            .map(
              (p) =>
                `<button class="bi" data-act="tool" data-id="${p}" aria-label="${TOOL[p].name}">${ic(TOOL[p].icon, 20)}<span>${TOOL[p].name}</span></button>`,
            )
            .join('');
    const t = `<button class="bi" data-act="tools" aria-current="${S.panel === 'tools'}" aria-label="Tools">${ic('tools', S.device === 'phone' ? 24 : 20)}<span>Tools</span></button>`;
    const k =
      S.device === 'desktop'
        ? `<button class="bi" data-act="palette" aria-label="Command palette"><span class="kbd">Cmd K</span></button>`
        : '';
    return `<nav class="bar surf ${S.device === 'desktop' ? 'brk' : ''}" aria-label="Modes and tools">${modes}${pins}${S.device === 'phone' ? '' : '<span class="vsep"></span>'}${t}${k}</nav>`;
  }

  function layersPill() {
    if (S.mode !== 'live') return '';
    const on = S.layer !== 'none';
    return `<div class="lp"><button class="pill surf" data-act="layers" aria-label="Layers${on ? ', ' + OVERLAY_NAME[S.layer] : ''}">${ic('layers')}Layers${on ? `<span class="badge">1</span>` : ''}</button>${on ? `<span class="legend surf"><span>${OVERLAY_NAME[S.layer]}</span><i></i></span>` : ''}</div>`;
  }

  function tray() {
    if (!S.notices.length) return '';
    const [first, ...rest] = S.notices;
    const row = (n, top) =>
      `<div class="note surf ${n.level}" role="${n.level === 'crit' ? 'alert' : 'status'}"><span class="ic0">${ic(n.icon, 20)}</span><span class="tx" title="${esc(n.text)}">${esc(n.text)}</span>${n.actions.map((a, i) => `<button class="nb ${i === 0 && n.actions.length > 1 ? 'sec' : ''}" data-act="notice" data-id="${n.id}" data-a="${esc(a)}">${esc(a)}</button>`).join('')}</div>`;
    const more = rest.length
      ? `<button class="more surf" data-act="trayopen" aria-expanded="${S.trayOpen}">${S.trayOpen ? 'Fewer' : '+' + rest.length + ' more'}</button>`
      : '';
    return `<div class="tray" aria-label="Notices">${row(first)}${S.trayOpen ? rest.map(row).join('') : ''}${more}</div>`;
  }

  /* ---------- panels ---------- */
  const head = (title, extra = '') =>
    `<div class="ph"><h3>${esc(title)}</h3>${extra}<button class="hit" data-act="close" aria-label="Close ${esc(title)}">${ic('close')}</button></div>`;
  const panelBox = (title, body, cls = '', extra = '') =>
    `<section class="panel surf brk ${cls} ${S.device === 'phone' && S.detent === 'full' ? 'full' : ''}" role="dialog" aria-label="${esc(title)}"><button class="grab" data-act="detent" aria-label="Resize sheet"></button>${head(title, extra)}<div class="pb">${body}</div></section>`;

  const tile = (t) =>
    `<button class="tile ${S.pinMode ? 'pinmode' : ''}" data-act="${S.pinMode ? 'pin' : 'tool'}" data-id="${t.id}" ${S.pinMode ? `aria-pressed="${S.pins.includes(t.id)}"` : ''}>${ic(t.icon, 24)}<span>${esc(t.name)}</span>${S.pins.includes(t.id) ? `<span class="pinned on" aria-hidden="true">${ic('star', 14)}</span>` : ''}</button>`;
  function toolsBody() {
    const q = S.toolQ.trim().toLowerCase();
    const all = Object.values(TOOL).filter((t) => !q || t.name.toLowerCase().includes(q));
    if (q)
      return all.length
        ? `<div class="grid">${all.map((t) => tile(t)).join('')}</div>`
        : `<p class="empty">No tool matches "${esc(q)}". Press Cmd K to search everything.</p>`;
    const pinned = S.pins.map((p) => TOOL[p]);
    return (
      `<div class="gt"><span class="cap">Pinned</span><span class="cap" style="margin-left:auto">${S.pins.length}/${MAX_PINS[S.device]}</span></div><div class="grid">${pinned.map((t) => tile(t)).join('') || '<p class="empty">Press Edit pins, then tap a tool to pin it to the bar.</p>'}</div>` +
      TOOLS.map(
        ([g, l]) =>
          `<div class="gt"><span class="cap">${g}</span></div><div class="grid">${l.map(([id]) => tile(TOOL[id])).join('')}</div>`,
      ).join('')
    );
  }
  function toolsPanel() {
    const body = `<div class="chips"><button class="chip" data-act="pinmode" aria-pressed="${!!S.pinMode}">${S.pinMode ? 'Done pinning' : 'Edit pins'}</button><span class="empty" style="align-self:center">${S.pinMode ? 'Tap a tool to pin or unpin it' : 'Long press or right click also pins'}</span></div><label class="search">${ic('search')}<input id="toolq" type="search" placeholder="Search tools and settings" value="${esc(S.toolQ)}" aria-label="Search tools"></label><div id="toolres">${toolsBody()}</div>`;
    if (S.device === 'desktop')
      return `<section class="pop surf brk" role="dialog" aria-label="Tools"><div class="ph"><h3>Tools</h3><button class="hit" data-act="close" aria-label="Close Tools">${ic('close')}</button></div><div class="pb">${body}</div></section>`;
    return panelBox('Tools', body, '', '');
  }

  function layersPanel() {
    const tabs = `<div class="seg" role="tablist">${[
      ['overlay', 'Overlay'],
      ['time', 'Time'],
      ['events', 'Events'],
    ]
      .map(
        ([id, n]) =>
          `<button role="tab" data-act="ltab" data-id="${id}" aria-pressed="${S.layerTab === id}">${n}</button>`,
      )
      .join('')}</div>`;
    let body = '';
    if (S.layerTab === 'overlay')
      body =
        `<button class="row" data-act="layer" data-id="none" aria-pressed="${S.layer === 'none'}"><span class="radio"></span><span class="g">None<small>Show the house as it is</small></span></button>` +
        OVERLAYS.map(
          ([g, l]) =>
            `<div class="gt"><span class="cap">${g}</span></div>${l.map(([id, n]) => `<button class="row" data-act="layer" data-id="${id}" aria-pressed="${S.layer === id}"><span class="radio"></span><span class="g">${n}</span></button>`).join('')}`,
        ).join('') +
        `<p class="empty">One overlay at a time. Options such as strength or wind sit under the layer you pick.</p>`;
    if (S.layerTab === 'time') {
      const label =
        S.time >= 100 ? 'Now (live)' : `${Math.round((100 - S.time) * 0.24 * 10) / 10} h ago`;
      body = `<div class="seg">${['Now', '24 hours', '7 days', '30 days'].map((n, i) => `<button data-act="range" data-id="${i}" aria-pressed="${(S.range || 1) === i}">${n}</button>`).join('')}</div><div class="big" style="margin:8px 0">${label}</div><input class="scrub" id="scrub" type="range" min="0" max="100" value="${S.time}" aria-label="Time"><p class="empty">Controls on the house are read only while you look at the past. Live returns to now.</p><button class="nb" data-act="live">Back to live</button>`;
    }
    if (S.layerTab === 'events')
      body = `<div class="chips">${['Doors and windows', 'Motion', 'Appliances', 'Heating'].map((c, i) => `<button class="chip" aria-pressed="${i < 2}">${c}</button>`).join('')}</div>${EVENTS.map((e) => `<div class="row"><span class="g">${esc(e.slice(7))}<small>${e.slice(0, 5)}</small></span></div>`).join('')}`;
    return panelBox('Layers', tabs + body);
  }

  function roomPanel() {
    const i = ROOMS.findIndex((r) => r.id === S.room);
    const r = ROOMS[i];
    const rows = r.lights
      .map(
        (l, k) =>
          `<div class="row"><span class="g">${esc(l[0])}</span><button class="sw" role="switch" aria-checked="${!!S.lights[i][k]}" data-act="light" data-r="${i}" data-k="${k}" aria-label="${esc(l[0])}"></button></div>`,
      )
      .join('');
    const nav = `<button class="hit" data-act="rnav" data-d="-1" aria-label="Previous room">${ic('down', 18).replace('<svg ', '<svg style="transform:rotate(90deg)" ')}</button><button class="hit" data-act="rnav" data-d="1" aria-label="Next room">${ic('down', 18).replace('<svg ', '<svg style="transform:rotate(-90deg)" ')}</button>`;
    return panelBox(
      r.name,
      `<div style="display:flex;gap:8px;align-items:baseline"><span class="big">${r.t ? r.t.toFixed(1) : '--'}</span><span class="cap">C now</span><span class="grow"></span><button class="nb" data-act="toast" data-msg="Walk: arrow keys or the touch pad (no scene in this prototype)">Walk</button><button class="nb" data-act="whole">Whole home</button></div><div class="gt"><span class="cap">Lights</span><span class="cap" style="margin-left:auto">${roomOn(i)}/${r.lights.length} on</span></div>${rows}`,
      '',
      nav,
    );
  }

  function catalogPanel() {
    const items = [
      ['Sofa', 'furniture'],
      ['Floor lamp', 'bulb'],
      ['Bed', 'furniture'],
      ['Desk', 'ruler'],
      ['Plant', 'tree'],
      ['TV unit', 'tv'],
    ];
    return panelBox(
      'Catalog',
      `<label class="search">${ic('search')}<input type="search" placeholder="Search: sofa, bed, lamp" aria-label="Search catalog" autofocus></label><div class="chips">${['Browse', 'Favourites', 'Recent', 'My pieces'].map((c, i) => `<button class="chip" aria-pressed="${i === 0}">${c}</button>`).join('')}</div><div class="grid">${items.map(([n, i]) => `<button class="item" data-act="toast" data-msg="${n} placed. Undo is in the bar." >${ic(i, 28)}<span>${n}</span></button>`).join('')}</div><p class="empty">Drag a piece onto the plan, or tap it to place it (a tap alternative to every drag).</p>`,
      'left',
    );
  }
  function entitiesPanel() {
    const un = 28;
    const pct = Math.round(((53 - un) / 53) * 100);
    return panelBox(
      'Entities',
      `<button class="row" data-act="tool" data-id="twin"><span class="g"><b>${S.mapped}</b> of 53 devices on the plan<small>${53 - S.mapped} still to place</small></span><span class="badge">${53 - S.mapped}</span></button><div class="progress"><i style="width:${Math.round((S.mapped / 53) * 100)}%"></i></div><label class="search">${ic('search')}<input type="search" placeholder="Search name or entity id" aria-label="Search entities"></label>${['Living & kitchen', 'Hall', 'Office', 'Bedroom', 'Bathroom', 'Patio'].map((n) => `<div class="row"><span class="g">${n}</span><button class="nb" data-act="map">Map</button></div>`).join('')}`,
      'left',
    );
  }
  function scenesPanel() {
    return panelBox(
      'Scenes',
      `<div class="grid">${['Movie night', 'Good morning', 'Away', 'Bedtime', 'Dinner', 'Cleaning'].map((n) => `<button class="tile" data-act="toast" data-msg="Scene: ${n}">${ic('sparkle', 24)}<span>${n}</span></button>`).join('')}</div>`,
    );
  }
  function climatePanel() {
    const t = S.target || 22;
    return panelBox(
      'Climate',
      `<div style="text-align:center"><div class="cap">Target</div><div class="big" style="font-size:44px;margin:8px 0">${t.toFixed(1)}</div><div class="cap">Now 21.4, heating</div><div style="margin-top:12px"><button class="hit nb" data-act="target" data-d="-0.5" aria-label="Lower">-</button> <button class="hit nb" data-act="target" data-d="0.5" aria-label="Higher">+</button></div></div><div class="seg" style="margin-top:16px">${['Off', 'Heat', 'Cool', 'Auto'].map((n, i) => `<button aria-pressed="${i === 1}">${n}</button>`).join('')}</div>`,
    );
  }
  function energyPanel() {
    return panelBox(
      'Energy',
      `<div class="cap">House power</div><div class="big">640 W</div><div class="cap" style="margin-top:12px">Today</div><div class="big">7.8 kWh</div><p class="empty">Same content as today, restyled with the type scale. Fixture values.</p>`,
    );
  }
  function genericPanel(t) {
    return panelBox(
      t.name,
      `<p class="empty">The ${esc(t.name)} panel keeps its current content. In the redesign it only changes style (type scale, spacing, 44 px rows), joins the one-panel rule and gets an empty and an error state with Retry.</p><p class="empty">Esc closes it.</p>`,
    );
  }
  function settingsPanel(id) {
    if (id !== 'display') return genericPanel(TOOL[id]);
    return panelBox(
      'Display',
      `<div class="cap">Theme</div><div class="seg" style="margin-top:8px">${THEMES.map((t) => `<button data-act="theme" data-id="${t}" aria-pressed="${S.theme === t}">${t === 'contrast' ? 'High contrast' : t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div><div class="cap">Interface size</div><div class="seg" style="margin-top:8px">${['Small', 'Normal', 'Large', 'Extra large'].map((n, i) => `<button aria-pressed="${i === 1}">${n}</button>`).join('')}</div><p class="empty">Appearance now has a door: Tools, Manage, Display (today only the command palette reaches it on desktop).</p>`,
    );
  }
  function panel() {
    const p = S.panel;
    if (!p) return '';
    if (p === 'tools') return toolsPanel();
    if (p === 'layers') return layersPanel();
    if (p === 'room') return roomPanel();
    if (p === 'catalog') return catalogPanel();
    if (p === 'entities') return entitiesPanel();
    if (p === 'scenes') return scenesPanel();
    if (p === 'climate') return climatePanel();
    if (p === 'energy') return energyPanel();
    if (p === 'display') return settingsPanel('display');
    return genericPanel(TOOL[p] || { name: p });
  }

  function scenePop() {
    if (!S.sceneOpen) return '';
    return `<section class="scenepop surf brk" role="dialog" aria-label="Scene options"><div class="cap" style="margin-bottom:8px">Sky</div><div class="seg">${['Real sky', 'Day', 'Dusk', 'Night'].map((n, i) => `<button aria-pressed="${i === 0}">${n}</button>`).join('')}</div><div class="cap">Walls</div><div class="seg" style="margin-top:8px">${['Auto', 'All', 'None'].map((n, i) => `<button aria-pressed="${i === 0}">${n}</button>`).join('')}</div><button class="row"><span class="g">Declutter labels</span><span class="sw" role="switch" aria-checked="true"></span></button><button class="row"><span class="g">Cinema mode</span><span class="sw" role="switch" aria-checked="false"></span></button><p class="empty">Weather, season and holiday follow Home Assistant. These were 10 cells of the top bar.</p></section>`;
  }

  function flyout() {
    if (!S.flyout) return '';
    if (S.flyout === 'planmenu')
      return `<div class="flyout surf brk" role="menu" style="${S.device === 'phone' ? '' : 'top:' + (S.device === 'pi' ? 330 : 520) + 'px'}">${PLAN_MENU.map((n) => `<button class="frow" role="menuitem" data-act="toast" data-msg="${n}">${n}</button>`).join('')}</div>`;
    const g = (GROUPS[S.mode] || []).find((x) => x.id === S.flyout);
    if (!g) return '';
    const top =
      S.device === 'phone'
        ? ''
        : `top:${GROUPS[S.mode].indexOf(g) * 60 + (S.device === 'pi' ? 44 : 76)}px`;
    return `<div class="flyout surf brk" role="menu" style="${top}">${g.items.map(([n, i]) => `<button class="frow" role="menuitem" data-act="pick" data-g="${g.id}" data-n="${esc(n)}" aria-pressed="${S.active[S.mode + g.id] === n}">${ic(i, 20)}${n}</button>`).join('')}</div>`;
  }

  function palette() {
    if (!S.palette) return '';
    return `<div class="scrim" data-act="palbg"><div class="pal surf brk" role="dialog" aria-label="Command palette"><label class="search">${ic('search')}<input id="palq" type="search" autocomplete="off" placeholder="Search rooms, lights, tools, settings" value="${esc(S.palQ)}" aria-label="Command"></label><div class="pb" id="palres">${palRows()}</div><div class="keys"><span>Up Down navigate</span><span>Enter run</span><span>Esc close</span></div></div></div>`;
  }
  function commands() {
    const c = [];
    Object.values(TOOL).forEach((t) =>
      c.push({ n: t.name, k: t.group, i: t.icon, run: () => (S.panel = t.id) }),
    );
    ROOMS.forEach((r) =>
      c.push({ n: 'Enter ' + r.name, k: 'Room', i: 'room', run: () => enterRoom(r.id) }),
    );
    OVERLAYS.forEach(([, l]) =>
      l.forEach(([id, n]) =>
        c.push({
          n: 'Layer: ' + n,
          k: 'Layers',
          i: 'layers',
          run: () => {
            S.layer = id;
            S.mode = 'live';
          },
        }),
      ),
    );
    THEMES.forEach((t) =>
      c.push({
        n: 'Theme: ' + (t === 'contrast' ? 'High contrast' : t[0].toUpperCase() + t.slice(1)),
        k: 'Settings',
        i: 'sun',
        run: () => setTheme(t),
      }),
    );
    return c;
  }
  const palRow = (c, n) =>
    `<button class="pr ${n === S.palSel ? 'sel' : ''}" data-act="cmd" data-n="${n}">${ic(c.i, 18)}<span>${esc(c.n)}</span><span class="k">${esc(c.k)}</span></button>`;
  function palRows() {
    const q = S.palQ.trim().toLowerCase();
    const all = commands();
    if (q) {
      S.palList = all.filter((c) => c.n.toLowerCase().includes(q)).slice(0, 9);
      return S.palList.length
        ? S.palList.map(palRow).join('')
        : `<p class="empty">Nothing matches "${esc(q)}".</p>`;
    }
    // empty query: Recent, Suggested and the nearest rooms instead of a long list of "Focus" rows
    const pick = (names) => names.map((n) => all.find((c) => c.n === n)).filter(Boolean);
    const sections = [
      ['Recent', pick(['Scenes', 'Layer: Temperature', 'Climate'])],
      ['Suggested', pick(['Layers', 'Theme: Daylight', 'Graphics'])],
      ['Rooms', all.filter((c) => c.k === 'Room').slice(0, 3)],
    ];
    S.palList = sections.flatMap(([, l]) => l);
    let n = 0;
    return sections
      .map(
        ([t, l]) =>
          `<div class="gt"><span class="cap">${t}</span></div>${l.map((c) => palRow(c, n++)).join('')}`,
      )
      .join('');
  }

  /* ---------- render ---------- */
  function render() {
    const d = S.device;
    screen.dataset.device = d;
    screen.dataset.theme = S.theme;
    screen.style.setProperty('--bgimg', `url(${IMG.bg[d]})`);
    const phoneSheet =
      d === 'phone' && S.panel && S.panel !== 'tools' ? true : d === 'phone' && S.panel === 'tools';
    screen.classList.toggle('inset', phoneSheet && S.detent !== 'full');
    screen.classList.toggle('has-panel', !!S.panel && d !== 'phone');
    const edit = S.mode !== 'live';
    const hint = edit && HINT[S.mode] ? `<div class="hint scenebg">${HINT[S.mode]}</div>` : '';
    const toast = S.toast
      ? `<div class="toast surf" role="status">${esc(S.toast.msg)}${S.toast.undo ? '<button class="nb" data-act="toastundo">Undo</button>' : ''}</div>`
      : '';
    const tint = `<div class="tint ${S.layer !== 'none' ? 'on' : ''}" style="background:${TINT[S.layer] || 'none'}"></div>`;
    const today = S.today
      ? `<img class="today" src="${IMG.today[d]}" alt="Today's screen (current app) at this size"><span class="nolive">Today: the current app (fixture)</span>`
      : '';
    screen.innerHTML = `<div class="bg"></div>${tint}${strip()}${tray()}${edit ? '' : ''}${rail()}${layersPill()}${hint}${bar()}${panel()}${flyout()}${scenePop()}${toast}${palette()}${today}`;
    const q = $('#toolq');
    if (q && document.activeElement !== q && S.focusTool) {
      q.focus();
      q.setSelectionRange(q.value.length, q.value.length);
      S.focusTool = false;
    }
    const pq = $('#palq');
    if (pq) {
      pq.focus();
      pq.setSelectionRange(pq.value.length, pq.value.length);
    }
    measure();
  }

  /* ---------- actions ---------- */
  function setTheme(t) {
    S.theme = t;
    document
      .querySelectorAll('[data-theme-btn]')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.themeBtn === t)));
  }
  function enterRoom(id) {
    S.mode = 'live';
    S.room = id;
    S.panel = 'room';
    S.palette = false;
  }
  function closeTop() {
    if (S.palette) return ((S.palette = false), (S.palQ = ''), true);
    if (S.flyout) return ((S.flyout = null), true);
    if (S.sceneOpen) return ((S.sceneOpen = false), true);
    if (S.panel) {
      if (S.panel === 'room') S.room = null;
      S.panel = null;
      S.toolQ = '';
      return true;
    }
    return false;
  }
  function openPanel(p) {
    S.panel = p;
    S.flyout = null;
    S.sceneOpen = false;
    S.detent = 'half';
  }
  let toastTimer;
  function toast(msg, undo) {
    S.toast = { msg, undo };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      S.toast = null;
      render();
    }, 3500);
  }

  const A = {
    noop() {},
    mode(el) {
      S.mode = el.dataset.id;
      S.panel = null;
      S.flyout = null;
      if (S.mode !== 'live') S.room = null;
    },
    tools() {
      S.panel === 'tools'
        ? (S.panel = null)
        : (openPanel('tools'), (S.focusTool = S.device === 'desktop'));
    },
    tool(el) {
      const id = el.dataset.id;
      if (id === 'inbox') return openPanel('tools');
      S.toolQ = '';
      openPanel(id);
    },
    pinmode() {
      S.pinMode = !S.pinMode;
    },
    pin(el) {
      const id = el.dataset.id;
      const i = S.pins.indexOf(id);
      if (i >= 0) S.pins.splice(i, 1);
      else if (S.pins.length < MAX_PINS[S.device]) S.pins.push(id);
      else return toast(`Pin limit is ${MAX_PINS[S.device]} here. Unpin one first.`);
    },
    layers() {
      S.panel === 'layers' ? (S.panel = null) : openPanel('layers');
    },
    ltab(el) {
      S.layerTab = el.dataset.id;
    },
    layer(el) {
      S.layer = el.dataset.id;
    },
    range(el) {
      S.range = +el.dataset.id;
      if (S.range === 0) S.time = 100;
    },
    live() {
      S.time = 100;
      S.range = 0;
    },
    room(el) {
      S.room === el.dataset.id && S.panel === 'room'
        ? ((S.room = null), (S.panel = null))
        : enterRoom(el.dataset.id);
    },
    rnav(el) {
      const i = ROOMS.findIndex((r) => r.id === S.room);
      S.room = ROOMS[(i + +el.dataset.d + ROOMS.length) % ROOMS.length].id;
    },
    whole() {
      S.room = null;
      S.panel = null;
    },
    light(el) {
      const r = +el.dataset.r,
        k = +el.dataset.k;
      S.lights[r][k] = S.lights[r][k] ? 0 : 1;
      toast(`${ROOMS[r].lights[k][0]} ${S.lights[r][k] ? 'on' : 'off'}`, true);
      S.undo = [r, k];
    },
    toastundo() {
      if (S.undo) {
        const [r, k] = S.undo;
        S.lights[r][k] = S.lights[r][k] ? 0 : 1;
        S.undo = null;
      }
      S.toast = null;
    },
    toast(el) {
      toast(el.dataset.msg);
      S.flyout = null;
    },
    close() {
      closeTop();
    },
    detent() {
      S.detent = S.detent === 'half' ? 'full' : 'half';
    },
    scene() {
      S.sceneOpen = !S.sceneOpen;
      S.flyout = null;
    },
    palette() {
      S.palette = true;
      S.palQ = '';
      S.palSel = 0;
    },
    palbg(el, e) {
      if (e.target === el) closeTop();
    },
    cmd(el) {
      const c = (S.palList || [])[+el.dataset.n];
      if (c) {
        S.palette = false;
        S.palQ = '';
        c.run();
      }
    },
    notice(el) {
      const id = el.dataset.id;
      const a = el.dataset.a;
      if (/Acknowledge|Silence/.test(a)) S.notices = S.notices.filter((n) => n.id !== id);
      else if (/Snooze/.test(a)) {
        S.notices = S.notices.filter((n) => n.id !== id);
        toast('Snoozed 10 min');
      } else openPanel(id === 'twin' ? 'twin' : 'tools');
    },
    trayopen() {
      S.trayOpen = !S.trayOpen;
    },
    inbox() {
      S.trayOpen = !S.trayOpen;
    },
    theme(el) {
      setTheme(el.dataset.id);
    },
    target(el) {
      S.target = Math.round(((S.target || 22) + +el.dataset.d) * 2) / 2;
    },
    map() {
      S.mapped = Math.min(53, S.mapped + 1);
      toast('Mapped. Twin health recalculated.');
    },
    group(el) {
      const g = GROUPS[S.mode].find((x) => x.id === el.dataset.id);
      if (g.panel) {
        S.panel === g.panel ? (S.panel = null) : openPanel(g.panel);
        return;
      }
      if (g.items.length === 1) {
        S.active[S.mode] = g.id;
        S.flyout = null;
        toast(g.items[0][0] + ' tool');
        return;
      }
      S.flyout = S.flyout === g.id ? null : g.id;
    },
    pick(el) {
      S.active[S.mode + el.dataset.g] = el.dataset.n;
      S.active[S.mode] = el.dataset.g;
      S.flyout = null;
      toast(el.dataset.n + ' tool');
    },
    planmenu() {
      S.flyout = S.flyout === 'planmenu' ? null : 'planmenu';
    },
  };

  screen.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || !A[el.dataset.act]) return;
    const keepFocus = el.dataset.act === 'pin';
    A[el.dataset.act](el, e);
    render();
    if (keepFocus) $('#toolq')?.blur();
  });
  screen.addEventListener('input', (e) => {
    if (e.target.id === 'toolq') {
      S.toolQ = e.target.value;
      $('#toolres').innerHTML = toolsBody();
    }
    if (e.target.id === 'palq') {
      S.palQ = e.target.value;
      S.palSel = 0;
      $('#palres').innerHTML = palRows();
    }
    if (e.target.id === 'scrub') {
      S.time = +e.target.value;
      S.range = 1;
      const big = $('.panel .big');
      if (big)
        big.textContent =
          S.time >= 100 ? 'Now (live)' : `${Math.round((100 - S.time) * 0.24 * 10) / 10} h ago`;
    }
  });
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      A.palette();
      return render();
    }
    if (e.key === 'Escape' && closeTop()) {
      e.preventDefault();
      return render();
    }
    if (S.palette && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      const n = (S.palList || []).length || 1;
      S.palSel = (S.palSel + (e.key === 'ArrowDown' ? 1 : n - 1)) % n;
      $('#palres').innerHTML = palRows();
    }
    if (S.palette && e.key === 'Enter') {
      const c = (S.palList || [])[S.palSel];
      if (c) {
        S.palette = false;
        S.palQ = '';
        c.run();
        render();
      }
    }
  });

  /* ---------- header controls, scale, metrics ---------- */
  function fit() {
    const wrap = $('#stagewrap'),
      dev = $('#device');
    const w = screen.offsetWidth,
      h = screen.offsetHeight;
    const k = Math.min((wrap.clientWidth - 36) / w, (wrap.clientHeight - 36) / h, 1.5);
    dev.style.width = w + 'px';
    dev.style.height = h + 'px';
    dev.style.transform = `scale(${k})`; // layout box stays full size, centred by the flex wrap; the transform only scales the picture
  }
  function measure() {
    const vis = [...screen.querySelectorAll('button, input, [role=switch], [role=tab]')].filter(
      (e) =>
        e.offsetParent !== null && !e.closest('.today, .scrim, .panel, .pop, .flyout, .scenepop'),
    );
    const min = isCoarse() ? 44 : 32;
    const small = vis.filter(
      (e) => Math.min(e.offsetWidth, e.offsetHeight) < min && !e.classList.contains('grab'),
    ).length;
    const barBtns = screen.querySelectorAll('.bar .bi').length;
    $('#m-controls').textContent = vis.length;
    $('#m-small').textContent = small;
    $('#m-small-min').textContent = min;
    $('#m-bar').textContent = barBtns;
  }
  function setDevice(d) {
    const theme = S.theme;
    S = fresh(d);
    S.theme = theme;
    document
      .querySelectorAll('[data-device-btn]')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.deviceBtn === d)));
    screen.dataset.device = d;
    render();
    fit();
  }
  document
    .querySelectorAll('[data-device-btn]')
    .forEach((b) => b.addEventListener('click', () => setDevice(b.dataset.deviceBtn)));
  document.querySelectorAll('[data-theme-btn]').forEach((b) =>
    b.addEventListener('click', () => {
      setTheme(b.dataset.themeBtn);
      render();
    }),
  );
  $('#today').addEventListener('click', (e) => {
    S.today = !S.today;
    e.currentTarget.setAttribute('aria-pressed', String(S.today));
    render();
  });
  $('#reset').addEventListener('click', () => setDevice(S.device));
  $('#crit').addEventListener('click', () => {
    S.notices = S.notices.filter((n) => n.level !== 'crit');
    S.notices.unshift({
      id: 'leak',
      level: 'crit',
      icon: 'drop',
      text: 'Water leak: Bathroom floor sensor wet',
      actions: ['Shut-off valve', 'Silence'],
    });
    render();
  });
  $('#ackall').addEventListener('click', () => {
    S.notices = [];
    render();
  });
  $('#openpal').addEventListener('click', () => {
    A.palette();
    render();
  });
  window.addEventListener('resize', fit);

  const qd = new URLSearchParams(location.search).get('device');
  setDevice(['phone', 'pi', 'desktop'].includes(qd) ? qd : 'phone');
})();
