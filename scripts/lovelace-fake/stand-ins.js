// STAND-INS for Home Assistant's frontend elements, for the fake Lovelace page only (docs/lovelace-cards.md, "Verifying without Home Assistant"). They are NOT Home Assistant:
// ha-card is a plain block, ha-icon draws a generic glyph (a rounded square with the icon's first letter), ha-state-icon does the same from the entity, ha-form renders the
// selectors the cards' editors use as plain inputs. Real HA draws these differently: anything that depends on them can only be confirmed in a real Home Assistant.

class FakeCard extends HTMLElement {
  connectedCallback() {
    if (!this.shadowRoot) {
      const r = this.attachShadow({ mode: 'open' });
      r.innerHTML = '<style>:host{display:block;background:var(--ha-card-background,var(--card-background-color,#1c1c1c));border-radius:var(--ha-card-border-radius,12px);box-shadow:var(--ha-card-box-shadow,0 2px 6px #0004);border:var(--ha-card-border-width,1px) solid var(--ha-card-border-color,#ffffff18)}</style><slot></slot>';
    }
  }
}

function glyph(name) {
  const letter = (name || '?').replace(/^[a-z]+:/, '').charAt(0).toUpperCase();
  return `<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="6" fill="none" stroke="currentColor" stroke-width="1.8"/><text x="12" y="16.2" text-anchor="middle" font-size="11" font-weight="700" fill="currentColor" stroke="none">${letter}</text></svg>`;
}

class FakeIcon extends HTMLElement {
  static get observedAttributes() { return ['icon']; }
  connectedCallback() { this.render(); }
  attributeChangedCallback() { this.render(); }
  render() {
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' }).innerHTML = '<style>:host{display:inline-flex;width:var(--mdc-icon-size,24px);height:var(--mdc-icon-size,24px)}</style><span style="display:contents"></span>';
    this.shadowRoot.querySelector('span').innerHTML = glyph(this.getAttribute('icon'));
    this.title = this.getAttribute('icon') || '';
  }
}

class FakeStateIcon extends HTMLElement {
  set stateObj(v) { this._st = v; this.render(); }
  get stateObj() { return this._st; }
  set hass(v) { this._h = v; }
  connectedCallback() { this.render(); }
  render() {
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' }).innerHTML = '<style>:host{display:inline-flex;width:var(--mdc-icon-size,24px);height:var(--mdc-icon-size,24px)}</style><span style="display:contents"></span>';
    this.shadowRoot.querySelector('span').innerHTML = glyph(this._st?.attributes?.icon || this._st?.entity_id || '?');
  }
}

/** A flat, minimal ha-form: text, number, boolean, select, entity, icon, ui_action and object selectors, expandable and grid groups. Emits value-changed like the real one. */
class FakeForm extends HTMLElement {
  constructor() { super(); this.attachShadow({ mode: 'open' }); }
  set data(v) { this._data = v || {}; this.render(); }
  get data() { return this._data; }
  set schema(v) { this._schema = v || []; this.render(); }
  get schema() { return this._schema; }
  connectedCallback() { this.render(); }
  label(item) { return this.computeLabel ? this.computeLabel(item) : item.name; }
  emit(name, value) {
    const next = { ...(this._data || {}) };
    if (value === undefined || value === '') delete next[name]; else next[name] = value;
    this._data = next;
    this.dispatchEvent(new CustomEvent('value-changed', { detail: { value: next }, bubbles: true, composed: true }));
  }
  field(item, data, set) {
    const sel = item.selector || {};
    const kind = Object.keys(sel)[0];
    const id = `f_${item.name.replace(/\W/g, '_')}`;
    const wrap = document.createElement('label');
    wrap.style.cssText = 'display:flex;flex-direction:column;gap:2px;margin:6px 0;font:13px sans-serif';
    const help = this.computeHelper ? this.computeHelper(item) : '';
    wrap.innerHTML = `<span>${this.label(item)}</span>`;
    let input;
    const v = data[item.name];
    if (kind === 'boolean') {
      input = document.createElement('input'); input.type = 'checkbox'; input.checked = v === true;
      input.addEventListener('change', () => set(item.name, input.checked));
    } else if (kind === 'select') {
      input = document.createElement('select');
      const opts = sel.select.options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
      input.innerHTML = '<option value=""></option>' + opts.map((o) => `<option value="${o.value}" ${v === o.value ? 'selected' : ''}>${o.label}</option>`).join('');
      input.addEventListener('change', () => set(item.name, input.value || undefined));
    } else if (kind === 'number') {
      input = document.createElement('input'); input.type = 'number'; input.value = v ?? '';
      input.addEventListener('change', () => set(item.name, input.value === '' ? undefined : Number(input.value)));
    } else if (kind === 'ui_action') {
      input = document.createElement('select');
      const kinds = ['more-info', 'toggle', 'perform-action', 'navigate', 'url', 'none'];
      input.innerHTML = '<option value=""></option>' + kinds.map((k) => `<option ${v?.action === k ? 'selected' : ''}>${k}</option>`).join('');
      input.addEventListener('change', () => set(item.name, input.value ? { action: input.value } : undefined));
    } else if (kind === 'object') {
      input = document.createElement('textarea'); input.value = v ? JSON.stringify(v) : '';
      input.addEventListener('change', () => { try { set(item.name, input.value ? JSON.parse(input.value) : undefined); } catch { /* ignore */ } });
    } else if (kind === 'entity' && sel.entity.multiple) {
      input = document.createElement('input'); input.value = Array.isArray(v) ? v.join(', ') : '';
      input.addEventListener('change', () => set(item.name, input.value ? input.value.split(',').map((x) => x.trim()).filter(Boolean) : undefined));
    } else {
      input = document.createElement('input'); input.type = 'text'; input.value = v ?? '';
      input.addEventListener('change', () => set(item.name, input.value || undefined));
    }
    input.id = id;
    wrap.append(input);
    if (help) { const h = document.createElement('small'); h.textContent = help; h.style.opacity = '.7'; wrap.append(h); }
    return wrap;
  }
  build(items, data, set, into) {
    for (const item of items || []) {
      if (item.type === 'expandable') {
        const d = document.createElement('details');
        d.innerHTML = `<summary>${item.title || item.name}</summary>`;
        this.build(item.schema, data[item.name] || {}, (k, v) => set(item.name, { ...(data[item.name] || {}), [k]: v }), d);
        into.append(d);
      } else if (item.type === 'grid') this.build(item.schema, data, set, into);
      else into.append(this.field(item, data, set));
    }
  }
  render() {
    if (!this._schema) return;
    const root = this.shadowRoot;
    root.innerHTML = '';
    const box = document.createElement('div');
    this.build(this._schema, this._data || {}, (k, v) => this.emit(k, v), box);
    root.append(box);
  }
}

for (const [tag, ctor] of [['ha-card', FakeCard], ['ha-icon', FakeIcon], ['ha-state-icon', FakeStateIcon], ['ha-form', FakeForm]])
  if (!customElements.get(tag)) customElements.define(tag, ctor);
