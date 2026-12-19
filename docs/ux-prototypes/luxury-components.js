/* Atelier reference screens, part 3: the components page. Every state is forced with .is-hover .is-pressed .is-focus so it can sit beside the others. */
(() => {
  const { ic, sw, rng, sec, THEMES } = LX;
  const box = (title, body, cls = '') => `<section class="cbox plate ${cls}"><h2 class="eyebrow cbox-h">${title}</h2>${body}</section>`;
  const cap = (t) => `<span class="cap">${t}</span>`;

  const STATES = [['', 'Default'], ['is-hover', 'Hover'], ['is-pressed', 'Pressed'], ['is-focus', 'Focus'], ['disabled', 'Disabled']];
  const btnRow = (label, make) => `<div class="bt-row"><span class="eyebrow bt-l">${label}</span>${STATES.map(([s, n]) => `<div class="bt-c">${make(s === 'disabled' ? 'disabled' : s, s === 'disabled')}${cap(n)}</div>`).join('')}</div>`;
  const b = (cls, text, icon = '') => (s, dis) => `<button class="btn ${cls} ${dis ? '' : s}" ${dis ? 'disabled' : ''}>${icon}${text}</button>`;

  const buttons = () => box('Buttons', [
    btnRow('Primary', b('primary', 'Save')),
    btnRow('Secondary', b('', 'Cancel')),
    btnRow('Ghost', b('ghost', 'Skip')),
    btnRow('Danger', b('danger', 'Delete')),
    btnRow('Icon', (s, dis) => `<button class="icon-btn ${dis ? '' : s}" aria-label="Layers" ${dis ? 'disabled' : ''}>${ic('layers')}</button>`),
    btnRow('Loading', (s, dis) => `<button class="btn primary is-loading ${dis ? '' : s}" aria-busy="true" ${dis ? 'disabled' : ''}>${ic('arc', 'i-sm')}Saving</button>`),
  ].join(''), 'span-all');

  const chips = () => box('Chips', `
    <div class="c-line">${cap('Status')}<span class="chip status ok"><i class="dot"></i>Normal</span><span class="chip status warn"><i class="dot"></i>High</span><span class="chip status bad"><i class="dot"></i>Offline</span><span class="chip status info"><i class="dot"></i>Idle</span></div>
    <div class="c-line">${cap('Filter')}<button class="chip is-filter is-on" aria-pressed="true">Lights</button><button class="chip is-filter" aria-pressed="false">Climate</button><button class="chip is-filter is-hover" aria-pressed="false">Media</button><button class="chip is-filter is-focus" aria-pressed="false">Sensors</button></div>
    <div class="c-line">${cap('Count')}<button class="chip is-filter is-on" aria-pressed="true">Lights<span class="chip count">13</span></button><button class="chip is-filter" aria-pressed="false">Open<span class="chip count">1</span></button><span class="chip count">4</span></div>`);

  const segs = () => box('Segmented control and tabs', `
    <div class="c-line"><div class="seg" role="group" aria-label="Period"><button aria-pressed="true">Day</button><button aria-pressed="false">Week</button><button aria-pressed="false">Month</button></div></div>
    <div class="c-line"><div class="seg" role="group" aria-label="View"><button aria-pressed="false">${ic('layers', 'i-sm')}Overlay</button><button aria-pressed="true" class="is-focus">${ic('clock', 'i-sm')}Time</button><button aria-pressed="false" disabled>${ic('list', 'i-sm')}Events</button></div></div>
    <div class="tabs" role="tablist"><button class="tab is-active" role="tab" aria-selected="true">Overlay</button><button class="tab is-hover" role="tab" aria-selected="false">Time</button><button class="tab" role="tab" aria-selected="false">Events</button></div>`);

  const field = (cls, label, attrs, unit = '', msg = '') => `<div class="field ${cls}"><label class="eyebrow">${label}</label><div class="in"><input ${attrs} aria-label="${label}" />${unit ? `<span class="unit">${unit}</span>` : ''}</div>${msg ? `<p class="hint is-bad">${ic('alert', 'i-sm')}${msg}</p>` : ''}</div>`;
  const inputs = () => box('Text inputs', `<div class="fields">
    ${field('', 'Default', 'placeholder="Room name"')}
    ${field('is-hover', 'Hover', 'placeholder="Room name"')}
    ${field('is-focus', 'Focus', 'placeholder="Room name"')}
    ${field('', 'Filled', 'value="Living &amp; Kitchen"')}
    ${field('is-error', 'Error', 'value="42"', '', 'Enter a value between 5 and 30.')}
    ${field('is-disabled', 'Disabled', 'value="Read only" disabled')}
    ${field('', 'With unit', 'value="20.0" inputmode="decimal"', '&deg;C')}
  </div>`, 'row-2');

  const switches = () => box('Switches and sliders', `
    <div class="c-line sw-line">${[['Off', 0, ''], ['On', 1, ''], ['Focus', 1, 'focus'], ['Disabled', 0, 'disabled'], ['Disabled on', 1, 'disabled']].map(([n, on, o]) => `<span class="sw-c">${sw(n, on, o)}${cap(n)}</span>`).join('')}</div>
    ${rng('c-r1', 'Brightness', 0, 100, 60, '%')}
    <div class="is-focus-rng">${rng('c-r2', 'Focus', 0, 100, 35, '%')}</div>
    ${rng('c-r3', 'Disabled', 0, 100, 80, '%', 'disabled')}`);

  const tips = () => box('Tooltips and keys', `
    <div class="c-line"><span class="tip-pop">Layers</span><span class="tip-pop">Command palette <kbd class="kbd">Cmd K</kbd></span><span class="tip-pop">Heating on</span></div>
    <div class="c-line">${cap('Keys')}<kbd class="kbd">Esc</kbd><kbd class="kbd">Enter</kbd><kbd class="kbd">G</kbd><kbd class="kbd">C</kbd></div>`);

  const focus = () => box('Keyboard focus ring', `
    <p class="c-note">Two pixels in brass with a soft halo, on every control.</p>
    <div class="c-line"><button class="btn primary is-focus">Save</button><div class="field is-focus"><div class="in"><input placeholder="Search" aria-label="Search" /></div></div><button class="tile is-focus">${ic('climate', 'i-lg')}<span>Climate</span></button></div>`, 'span-2');

  const rules = () => box('Rules', `
    <div class="c-rule">${cap('Diamond')}<div class="rule"><i class="rule-orn"></i></div></div>
    <div class="c-rule">${cap('Dot')}<div class="rule is-dot"><i class="rule-orn"></i></div></div>
    <div class="c-rule">${cap('Double')}<div class="rule is-double"><i class="rule-orn"></i></div></div>
    <div class="c-rule">${cap('Left')}<div class="rule is-left"><i class="rule-orn"></i></div></div>
    <div class="c-rule">${cap('Plain')}<div class="rule is-plain"></div></div>`);

  const plates = () => box('Plates', `<div class="plates">
    <div class="plate p-s"><span class="eyebrow">Matte</span><span class="p-t">Panel</span></div>
    <div class="plate is-raised p-s"><span class="eyebrow">Raised</span><span class="p-t">Sheet</span></div>
    <div class="plate has-ticks p-s"><span class="eyebrow">Ticks</span><span class="p-t">Registration</span></div>
    <div class="p-pic" style="background-image:url(${LX.BG.pi})"><div class="plate is-float p-s"><span class="eyebrow">Float</span><span class="p-t">Over the picture</span></div></div></div>`, 'span-2');

  const type = () => box('Eyebrow, numerals and type', `
    <div class="c-line"><p class="eyebrow">Eyebrow</p><p class="eyebrow is-accent">Accent</p></div>
    <div class="c-line c-num"><span class="numeral is-sm"><span class="numeral-value">23:47</span></span><span class="numeral"><span class="numeral-value">18.0</span><span class="numeral-unit">&deg;C</span></span><span class="numeral is-lg"><span class="numeral-value">1.4</span><span class="numeral-unit">kW</span></span></div>
    <h3 class="title t-xl">A quiet panel title</h3>
    <p class="t-body">Body text in the UI sans, calm and precise. Figures such as 1,284 and 20.5 line up in columns.</p>
    <p class="t-data">sensor.hall_temperature</p>`);

  const board = (theme, label, s) => `<div class="board" data-theme="${theme}" data-scheme="${LX.scheme(theme)}"${s.status !== 'default' ? ` data-status="${s.status}"` : ''}>
    <p class="eyebrow">${label}</p>${[['ok', 'Normal'], ['warn', 'Attention'], ['bad', 'Critical'], ['info', 'Information'], ['data', 'Reading']].map(([t, n]) => `<div class="b-row"><i class="dot ${t}"></i><span class="b-t ${t}">${n}</span><span class="chip fill ${t}">${n}</span></div>`).join('')}</div>`;
  const status = (s) => box('Status colours', `<div class="boards">${board('atelier', 'Atelier dark', s)}${board('atelier-light', 'Atelier light', s)}</div>`, 'span-all');

  LX.screens.components = (dev, s) => `<div class="app plain cmp"><div class="cmp-scroll">
    <header class="cmp-h"><p class="eyebrow is-accent">Reference</p><h1 class="title">Components</h1><div class="rule is-double"></div></header>
    <div class="cmp-grid">${buttons()}${chips()}${segs()}${inputs()}${switches()}${tips()}${focus()}${rules()}${plates()}${type()}${status(s)}</div>
  </div></div>`;
})();
