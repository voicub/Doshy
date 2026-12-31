// The visual editor of doshy-card (the card's getConfigElement loads this file only when someone edits the card). Built on Home Assistant's own form (ha-form).

const LABELS = {
  title: "Title (optional)",
  dashboard: "What to show",
  url: "Doshy address (empty: the one the integration uses)",
  plan: "Plan number (empty: the home plan)",
  view: "View",
  height: "Height (pixels such as 400, or a ratio such as 16/9; a mobile dashboard: 560 when empty)",
  theme: "Theme",
  kiosk: "Show only the 3D scene (no menus)",
  interactive: "Taps switch devices (the page no longer scrolls by touch over the card)",
  panel: "Show the rack's front view beside the 3D rack (wide cards)",
  exploded: "Show the house lifted apart (exploded view)",
};

/** What the picker offers for `dashboard`: the 3D home, plus the mobile dashboards Doshy has (asked through the integration; none when it cannot be asked). */
const dashboardField = (mobile) => ({
  name: "dashboard",
  selector: { select: { mode: "dropdown", custom_value: true, options: [{ value: "3d", label: "The 3D home" }, ...mobile.map((m) => ({ value: m.value, label: `Mobile dashboard: ${m.label}` }))] } },
});

const MOBILE_HIDES = ["plan", "view", "exploded"]; // settings of the 3D home that a mobile dashboard does not use
const isRackView = (config) => typeof config?.view === "string" && /^rack(:|$)/i.test(config.view.trim());

const SCHEMA = [
  { name: "title", selector: { text: {} } },
  { name: "url", selector: { text: { type: "url" } } },
  { name: "plan", selector: { text: {} } },
  {
    name: "view",
    selector: {
      select: {
        mode: "dropdown",
        custom_value: true, // for room:<name> and rack:<name>
        options: [
          { value: "3d", label: "Whole home in 3D" },
          { value: "overview", label: "Overview" },
          { value: "rack", label: "A rack (the first one in the plan)" },
        ],
      },
    },
  },
  { name: "height", selector: { text: {} } },
  {
    name: "theme",
    selector: { select: { mode: "dropdown", options: [{ value: "auto", label: "Follow Home Assistant" }, { value: "dark", label: "Dark" }, { value: "light", label: "Light" }] } },
  },
  { name: "kiosk", selector: { boolean: {} } },
  { name: "interactive", selector: { boolean: {} } },
  { name: "panel", selector: { boolean: {} } },
  { name: "exploded", selector: { boolean: {} } },
];

const DEFAULTS = { kiosk: true, interactive: false, view: "3d", theme: "auto", dashboard: "3d", panel: false, exploded: false };

const isMobile = (config) => typeof config?.dashboard === "string" && config.dashboard.startsWith("mobile:");

/** The settings without the fields left empty or equal to the default: the YAML stays short. */
function tidy(value) {
  const out = {};
  for (const [key, v] of Object.entries(value)) {
    const empty = v === undefined || v === null || v === "";
    if (!empty && v !== DEFAULTS[key]) out[key] = v;
  }
  return out;
}

class DoshyCardEditor extends HTMLElement {
  setConfig(config) {
    this._config = config;
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    if (this._form) this._form.hass = hass;
    if (!this._asked) this._askDashboards();
  }

  /** The mobile dashboards, once per editor: the integration asks Doshy (it needs the integration; without it the picker offers the 3D home and a typed value). */
  _askDashboards() {
    this._asked = true;
    this._hass.callWS({ type: "doshy/index" }).then(
      (r) => (this._mobile = Array.isArray(r?.mobile) ? r.mobile : []),
      () => (this._mobile = []),
    ).finally(() => this._render());
  }

  _schema() {
    const mobile = isMobile(this._config);
    const shown = (f) => !(mobile && MOBILE_HIDES.includes(f.name)) && (f.name !== "panel" || isRackView(this._config));
    return [SCHEMA[0], SCHEMA[1], dashboardField(this._mobile ?? []), ...SCHEMA.slice(2).filter(shown)];
  }

  _render() {
    if (!this._config) return;
    if (!customElements.get("ha-form")) {
      this.textContent = "The visual editor is not available here. Edit the card in YAML instead.";
      return;
    }
    if (!this._form) {
      this._form = document.createElement("ha-form");
      this._form.computeLabel = (field) => LABELS[field.name] ?? field.name;
      this._form.addEventListener("value-changed", (ev) => {
        ev.stopPropagation();
        const { type } = this._config;
        this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: { type, ...tidy(ev.detail.value) } }, bubbles: true, composed: true }));
      });
      this.replaceChildren(this._form);
    }
    this._form.hass = this._hass;
    this._form.schema = this._schema();
    this._form.data = { ...DEFAULTS, ...this._config };
  }
}

if (!customElements.get("doshy-card-editor")) customElements.define("doshy-card-editor", DoshyCardEditor);
