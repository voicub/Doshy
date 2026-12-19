/* Shared data and helpers for the Atelier reference page. Plain globals on window.LX, no build step. */
(() => {
  const LX = (window.LX = {});

  LX.SIZES = { phone: [390, 844], pi: [800, 480], desktop: [1366, 768] };
  LX.BG = {
    phone: 'shots/bg-phone.webp',
    pi: 'shots/bg-pi.webp',
    desktop: 'shots/bg-desktop.webp',
  };
  // [id, label, scheme]
  LX.THEMES = [
    ['atelier', 'Atelier', 'dark'],
    ['atelier-light', 'Atelier Light', 'light'],
    ['neon', 'Neon (today)', 'dark'],
    ['blueprint', 'Blueprint', 'dark'],
    ['daylight', 'Daylight', 'light'],
    ['amber', 'Amber', 'dark'],
    ['graphite', 'Graphite', 'dark'],
    ['contrast', 'High contrast', 'dark'],
  ];
  LX.scheme = (theme) => (LX.THEMES.find((t) => t[0] === theme) || [0, 0, 'dark'])[2];

  LX.SCENES = [
    ['live', 'Live'],
    ['tools', 'Tools sheet'],
    ['layers', 'Layers sheet'],
    ['panel', 'Panel'],
    ['palette', 'Command palette'],
    ['settings', 'Settings'],
    ['notices', 'Notices tray'],
    ['empty', 'Empty and error'],
    ['components', 'Components'],
  ];

  LX.ic = (name, cls = '') =>
    `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${name}"/></svg>`;

  LX.MODES = [
    ['live', 'Live', 'live'],
    ['plan', 'Plan', 'plan'],
    ['furniture', 'Furniture', 'furniture'],
    ['link', 'Link', 'link'],
    ['scenes', 'Scenes', 'scenes'],
    ['climate', 'Climate', 'climate'],
    ['energy', 'Energy', 'energy'],
    ['stats', 'Statistics', 'stats'],
    ['tools', 'Tools', 'tools'],
  ];

  // [name, lights on, lights total]
  LX.ROOMS = [
    ['Living & Kitchen', 0, 2],
    ['Hall', 0, 2],
    ['Office', 0, 6],
    ['Bedroom', 0, 1],
    ['Bathroom', 0, 1],
    ['Patio', 0, 1],
  ];

  LX.TOOLS = [
    ['Pinned', [['Scenes', 'scenes'], ['Climate', 'climate'], ['Energy', 'energy'], ['Statistics', 'stats']]],
    [
      'Home',
      [
        ['Climate', 'climate'], ['Energy', 'energy'], ['Statistics', 'stats'], ['Media', 'media'],
        ['TV', 'tv'], ['Calendar', 'calendar'], ['Notifications', 'bell'],
      ],
    ],
    [
      'Control',
      [['Scenes', 'scenes'], ['Entities', 'list'], ['Routines', 'clock'], ['Advisor', 'bulb']],
    ],
    [
      'Insight',
      [['Home health', 'heart'], ['Twin health', 'twin'], ['Maintenance', 'wrench'], ['Who is where', 'user']],
    ],
    [
      'Explore',
      [['Walkthrough', 'walk'], ['Sunlight', 'sun'], ['Night sky', 'moon'], ['Map', 'pin']],
    ],
  ];

  LX.OVERLAYS = [
    ['Climate', [['Temperature', 1], ['Humidity', 0], ['CO2', 0], ['Light', 0]]],
    ['People', [['Presence', 0]]],
    ['Energy and utilities', [['Power', 0], ['Circuits', 0], ['Water and pipes', 0], ['Network and Wi-Fi', 0]]],
    ['Analysis', [['Overheating', 0], ['Heat leaks', 0]]],
  ];

  LX.EVENTS = [
    ['17:04', 'Office window opened'],
    ['17:02', 'Entry door opened'],
    ['16:58', 'Kitchen motion'],
    ['16:40', 'Heating on, hall thermostat'],
    ['15:12', 'Washing machine finished'],
    ['14:31', 'Garage door closed'],
  ];

  // [name, area, value, unit, tone, status text]
  LX.STATS_ROWS = [
    ['Heat pump', 'Utility room', '11.2', 'kWh', 'ok', 'Normal'],
    ['Kitchen', 'Oven and hob', '6.4', 'kWh', 'ok', 'Normal'],
    ['Office', 'Desk and rack', '4.1', 'kWh', 'ok', 'Normal'],
    ['Water heater', 'Bathroom', '3.9', 'kWh', 'warn', 'High'],
    ['Car charger', 'Patio', '3.3', 'kWh', 'info', 'Idle'],
  ];

  LX.NOTICES = [
    {
      tone: 'bad', icon: 'alert', kind: 'Critical', time: '2 min ago',
      title: 'Water under the kitchen sink',
      text: 'The moisture sensor reports water. The main valve is still open.',
      actions: [['Close valve', 'danger is-solid'], ['Acknowledge', '']],
    },
    {
      tone: 'warn', icon: 'alert', kind: 'Warning', time: '17 min ago',
      title: 'Window open: Office',
      text: 'Open for 17 minutes while the heating is on.',
      actions: [['Snooze 10 min', ''], ['Acknowledge', 'ghost']],
    },
    {
      tone: 'info', icon: 'info', kind: 'Maintenance', time: '1 h ago',
      title: 'Five things need attention',
      text: 'Hallway Battery 245, Bedroom Battery 333, Living Room Battery 229 and two more.',
      actions: [['Open', '']],
    },
    {
      tone: 'ok', icon: 'ok', kind: 'Done', time: '06:00',
      title: 'Backup complete',
      text: 'Plans and settings were saved to Home Assistant.',
      actions: [],
    },
  ];

  // The accent presets are the only literal colours of this page: they are a user choice, not a token.
  // [id, label, dark accent rgb, light accent rgb]
  LX.ACCENTS = [
    ['brass', 'Brass', null, null],
    ['verdigris', 'Verdigris', '127 181 166', '31 95 80'],
    ['rosewood', 'Rosewood', '212 154 150', '138 58 58'],
    ['slate', 'Slate', '157 177 214', '52 80 126'],
    ['ivory', 'Ivory', '232 226 214', '70 62 50'],
  ];

  LX.rng = (id, label, min, max, val, unit, opts = '') => {
    const p = ((val - min) / (max - min)) * 100;
    return `<div class="rng-row"><label class="rng-l" for="${id}">${label}</label>
      <input class="rng" id="${id}" type="range" min="${min}" max="${max}" value="${val}" data-unit="${unit}" style="--p:${p}%" ${opts} />
      <output class="rng-v numeral"><span class="numeral-value">${val}</span><span class="numeral-unit">${unit}</span></output></div>`;
  };

  LX.sw = (label, on, opts = '') =>
    `<label class="switch ${opts.includes('focus') ? 'is-focus' : ''}"><input type="checkbox" role="switch" aria-label="${label}" ${on ? 'checked' : ''} ${opts.includes('disabled') ? 'disabled' : ''} /><i></i></label>`;

  LX.sec = (title, right = '') =>
    `<div class="sec-h"><h3 class="eyebrow">${title}</h3><span class="sec-line"></span>${right ? `<span class="eyebrow">${right}</span>` : ''}</div>`;

  LX.head = (eyebrow, title, close = true) =>
    `<header class="sheet-h"><div><p class="eyebrow is-accent">${eyebrow}</p><h2 class="title">${title}</h2></div>${
      close ? `<button class="icon-btn" data-go="live" aria-label="Close">${LX.ic('close')}</button>` : ''
    }</header>`;

  LX.screens = {};
})();
