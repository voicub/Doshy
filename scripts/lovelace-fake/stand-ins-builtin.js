// STAND-INS for two of Home Assistant's own cards, only to hold a Doshy card against them on the fake page (?compare=1): `hui-tile-card` and `hui-entities-card`. They use the
// theme variables the way Home Assistant's frontend does (surface, border, radius, shadow, font, text colours, the tile's coloured icon disc); they are not the real cards.
// Whether a Doshy card "matches" is judged against these here, and has to be confirmed against the real ones in Home Assistant.

const STYLE = `
:host { display:block; }
ha-card { display:block; box-sizing:border-box; background:var(--ha-card-background, var(--card-background-color, #fff)); color:var(--primary-text-color);
  border-radius:var(--ha-card-border-radius, 12px); box-shadow:var(--ha-card-box-shadow, none);
  border:var(--ha-card-border-width, 1px) solid var(--ha-card-border-color, var(--divider-color, #e0e0e0)); font-family:var(--ha-font-family-body, Roboto, sans-serif); font-size:var(--ha-font-size-m, 14px); }
.tile { display:flex; align-items:center; gap:12px; padding:10px; min-height:56px; }
.disc { width:36px; height:36px; border-radius:50%; display:flex; align-items:center; justify-content:center; flex:none; color:var(--c); background:color-mix(in srgb, var(--c) 20%, transparent); font-weight:700; }
.name { font-weight:500; line-height:20px; }
.state { font-size:12px; color:var(--secondary-text-color); line-height:16px; }
.head { padding:16px 16px 8px; font-size:24px; line-height:32px; letter-spacing:-.288px; color:var(--ha-card-header-color, var(--primary-text-color)); }
.row { display:flex; align-items:center; gap:16px; padding:0 16px; min-height:40px; }
.row .disc { width:24px; height:24px; background:none; color:var(--state-icon-color, #44739e); }
.row .val { margin-left:auto; color:var(--primary-text-color); }
`;

class Base extends HTMLElement {
  setConfig(c) {
    this.cfg = c;
    this.draw();
  }
  set hass(h) {
    this.h = h;
    this.draw();
  }
  getGridOptions() {
    return { columns: 6, rows: 'auto' };
  }
  draw() {
    if (!this.cfg || !this.h) return;
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
    this.shadowRoot.innerHTML = `<style>${STYLE}</style><ha-card>${this.body()}</ha-card>`;
  }
  name(id) {
    return this.h.states[id]?.attributes?.friendly_name ?? id;
  }
  value(id) {
    const s = this.h.states[id];
    return s
      ? `${s.state}${s.attributes?.unit_of_measurement ? ` ${s.attributes.unit_of_measurement}` : ''}`
      : 'unavailable';
  }
  on(id) {
    return this.h.states[id]?.state === 'on';
  }
}

class FakeTile extends Base {
  body() {
    const id = this.cfg.entity;
    const color = this.on(id)
      ? 'var(--state-active-color, #fdd835)'
      : 'var(--state-icon-color, #44739e)';
    return `<div class="tile"><div class="disc" style="--c:${color}">${this.name(id).charAt(0)}</div><div><div class="name">${this.name(id)}</div><div class="state">${this.value(id)}</div></div></div>`;
  }
}

class FakeEntities extends Base {
  body() {
    const rows = this.cfg.entities
      .map(
        (id) =>
          `<div class="row"><div class="disc">${this.name(id).charAt(0)}</div><div>${this.name(id)}</div><div class="val">${this.value(id)}</div></div>`,
      )
      .join('');
    return `${this.cfg.title ? `<div class="head">${this.cfg.title}</div>` : ''}<div style="padding:${this.cfg.title ? 0 : 8}px 0 8px">${rows}</div>`;
  }
}

for (const [tag, ctor] of [
  ['hui-tile-card', FakeTile],
  ['hui-entities-card', FakeEntities],
])
  if (!customElements.get(tag)) customElements.define(tag, ctor);

/** The built-in cards shown above a scenario with ?compare=1, as page cells: [{ cols, config }]. */
export const COMPARE_CARDS = [
  { cols: 6, config: { type: 'hui-tile-card', entity: 'light.living_room' } },
  { cols: 6, config: { type: 'hui-tile-card', entity: 'sensor.living_temperature' } },
  {
    cols: 12,
    config: {
      type: 'hui-entities-card',
      title: 'Built in entities card',
      entities: ['light.kitchen', 'sensor.living_temperature', 'binary_sensor.front_door'],
    },
  },
];
