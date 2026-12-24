import type { Hass } from '@/features/lovelace/domain/lovelace-hass.model';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import {
  elementFields,
  flatten,
  formSchema,
  getPath,
  setPath,
} from '@/features/lovelace/domain/lovelace-schema.utils';
import type {
  CardSpec,
  EditorTab,
  FieldSpec,
  FormItem,
} from '@/features/lovelace/domain/lovelace-spec.model';

/**
 * The visual editor of every Doshy card, built from the card's CardSpec (docs/lovelace-cards.md, "The editor"): tabs Content, Look, Elements, Actions and Advanced; every
 * field is a Home Assistant `ha-form` selector (entity pickers, sliders, icon picker, action editor), the per element style forms are collapsed sections, lists (rules,
 * visibility) are rows you add, move and remove. Home Assistant's card dialog shows the live preview beside it. Values are written into the config as the YAML would be.
 */

type HaForm = HTMLElement & {
  hass?: Hass;
  data?: Record<string, unknown>;
  schema?: FormItem[];
  computeLabel?: (item: { name: string }) => string;
  computeHelper?: (item: { name: string }) => string | undefined;
};

type Cfg = Record<string, unknown>;

const TABS: { id: EditorTab; label: string }[] = [
  { id: 'content', label: 'Content' },
  { id: 'look', label: 'Look' },
  { id: 'elements', label: 'Elements' },
  { id: 'actions', label: 'Actions' },
  { id: 'advanced', label: 'Advanced' },
];

const CSS = `
:host { display: block; color: var(--primary-text-color); }
.tabs { display: flex; gap: 4px; flex-wrap: wrap; border-bottom: 1px solid var(--divider-color); margin-bottom: 12px; }
.tabs button { appearance: none; border: 0; background: none; color: var(--secondary-text-color); font: inherit; padding: 8px 12px; cursor: pointer; border-bottom: 2px solid transparent; }
.tabs button[aria-selected='true'] { color: var(--primary-color); border-bottom-color: var(--primary-color); }
section { display: flex; flex-direction: column; gap: 12px; }
details { border: 1px solid var(--divider-color); border-radius: 10px; padding: 0 12px; }
details > summary { cursor: pointer; padding: 10px 0; font-weight: 500; }
details[open] > summary { border-bottom: 1px solid var(--divider-color); margin-bottom: 10px; }
details > .inner { padding-bottom: 12px; display: flex; flex-direction: column; gap: 12px; }
.row-actions { display: flex; gap: 8px; flex-wrap: wrap; }
button.small { appearance: none; border: 1px solid var(--divider-color); background: none; color: var(--primary-text-color); font: inherit; border-radius: 8px; padding: 4px 10px; cursor: pointer; }
button.small.danger { color: var(--error-color); }
.hint { color: var(--secondary-text-color); font-size: 12px; line-height: 1.4; }
h4 { margin: 4px 0; font-weight: 500; }
.missing { padding: 12px; background: var(--warning-color, #b45309); color: #fff; border-radius: 8px; }
`;

export class DoshyEditor extends HTMLElement {
  private cfg: Cfg = {};
  private spec?: CardSpec;
  private hassObj?: Hass;
  private tab: EditorTab = 'content';
  private lastEmitted = '';
  private readonly root: ShadowRoot;
  private readonly forms = new Set<HaForm>();

  constructor() {
    super();
    this.root = this.attachShadow({ mode: 'open' });
  }

  set hass(h: Hass) {
    this.hassObj = h;
    this.forms.forEach((f) => (f.hass = h));
  }

  setConfig(config: Cfg): void {
    if (JSON.stringify(config) === this.lastEmitted && this.spec) return; // our own change coming back: keep focus and open sections
    this.cfg = config;
    const type = String(config.type ?? '').replace(/^custom:/, '');
    this.spec = (customElements.get(type) as unknown as { spec?: CardSpec } | undefined)?.spec;
    this.render();
  }

  private emit(next: Cfg): void {
    this.cfg = next;
    this.lastEmitted = JSON.stringify(next);
    this.dispatchEvent(
      new CustomEvent('config-changed', {
        detail: { config: next },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private labelOf(fields: readonly FieldSpec[]): (item: { name: string }) => string {
    return (item) => fields.find((f) => f.key === item.name)?.label ?? item.name;
  }

  private helperOf(fields: readonly FieldSpec[]): (item: { name: string }) => string | undefined {
    return (item) => fields.find((f) => f.key === item.name)?.help;
  }

  /** An ha-form for `fields`, editing the values `read()` gives, reporting every changed key to `write`. */
  private form(
    fields: readonly FieldSpec[],
    read: () => unknown,
    write: (key: string, value: unknown) => void,
  ): HaForm {
    const f = document.createElement('ha-form') as HaForm;
    f.hass = this.hassObj;
    f.data = { ...flatten(read(), fields), ...defaultsOf(fields, read()) };
    f.schema = formSchema(fields);
    f.computeLabel = this.labelOf(fields);
    f.computeHelper = this.helperOf(fields);
    f.addEventListener('value-changed', (e) => {
      e.stopPropagation();
      const value = (e as CustomEvent<{ value: Record<string, unknown> }>).detail.value ?? {};
      const before = { ...defaultsOf(fields, read()), ...flatten(read(), fields) };
      for (const field of fields)
        if (
          value[field.key] !== before[field.key] &&
          !(value[field.key] === undefined && before[field.key] === undefined)
        )
          write(field.key, value[field.key]);
    });
    this.forms.add(f);
    return f;
  }

  private tabFields(tab: EditorTab): FieldSpec[] {
    return (this.spec?.fields ?? []).filter(
      (f) =>
        (f.tab ?? 'content') === tab &&
        f.kind !== 'list' &&
        (!f.when || getPath(this.cfg, f.when.key) === f.when.equals),
    );
  }

  private render(): void {
    this.forms.clear();
    const spec = this.spec;
    this.root.innerHTML = `<style>${CSS}</style>`;
    if (!spec) {
      const note = document.createElement('div');
      note.className = 'missing';
      note.textContent =
        'This card type is not a Doshy card, or it has not loaded yet. Reload the page, or use the code editor.';
      this.root.append(note);
      return;
    }
    if (!customElements.get('ha-form')) {
      const note = document.createElement('div');
      note.className = 'missing';
      note.textContent =
        'Home Assistant did not load its form editor on this page. Use the code editor (Show code editor).';
      this.root.append(note);
      return;
    }
    const tabs = document.createElement('div');
    tabs.className = 'tabs';
    tabs.setAttribute('role', 'tablist');
    for (const t of TABS) {
      const b = document.createElement('button');
      b.textContent = t.label;
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(t.id === this.tab));
      b.addEventListener('click', () => {
        this.tab = t.id;
        this.render();
      });
      tabs.append(b);
    }
    const section = document.createElement('section');
    section.setAttribute('role', 'tabpanel');
    this.root.append(tabs, section);
    if (this.tab === 'elements') this.renderElements(section, spec);
    else {
      const fields = this.tabFields(this.tab);
      if (fields.length)
        section.append(
          this.form(
            fields,
            () => this.cfg,
            (k, v) => this.emit(setPath(this.cfg, k, v)),
          ),
        );
      this.renderLists(section, spec);
      if (this.tab === 'content' && !fields.length)
        section.append(
          hint('This card has no content settings: use the Look, Elements and Advanced tabs.'),
        );
    }
    if (this.tab === 'advanced')
      section.append(
        hint(
          'Everything here is also in the code editor (YAML): elements.<element>.<setting>, rules, visibility, look. See docs/lovelace-cards.md.',
        ),
      );
  }

  private renderElements(section: HTMLElement, spec: CardSpec): void {
    section.append(
      hint(
        'Style any part of the card on its own. Leave a setting empty to keep the Look and the card default. Rules (Advanced) can change these by state.',
      ),
    );
    for (const el of spec.elements) {
      const fields = elementFields(el);
      const d = document.createElement('details');
      const used = Object.keys(
        (getPath(this.cfg, `elements.${el.id}`) as Cfg | undefined) ?? {},
      ).length;
      d.innerHTML = `<summary>${esc(el.label)}${used ? ` (${used} set)` : ''}</summary>`;
      const inner = document.createElement('div');
      inner.className = 'inner';
      d.append(inner);
      let built = false;
      d.addEventListener('toggle', () => {
        if (!d.open || built) return;
        built = true;
        inner.append(
          this.form(
            fields,
            () => getPath(this.cfg, `elements.${el.id}`) ?? {},
            (k, v) => this.emit(setPath(this.cfg, `elements.${el.id}.${k}`, v)),
          ),
        );
        const reset = document.createElement('button');
        reset.className = 'small danger';
        reset.textContent = 'Reset this element';
        reset.addEventListener('click', () => {
          this.emit(setPath(this.cfg, `elements.${el.id}`, undefined));
          this.render();
        });
        inner.append(reset);
      });
      section.append(d);
    }
  }

  private renderLists(section: HTMLElement, spec: CardSpec): void {
    for (const f of spec.fields.filter(
      (x) =>
        x.kind === 'list' &&
        (x.tab ?? 'content') === this.tab &&
        (!x.when || getPath(this.cfg, x.when.key) === x.when.equals),
    ))
      section.append(this.listEditor(f));
  }

  private listEditor(f: FieldSpec): HTMLElement {
    const wrap = document.createElement('div');
    wrap.innerHTML = `<h4>${esc(f.label)}</h4>${f.help ? `<div class="hint">${esc(f.help)}</div>` : ''}`;
    const rows = (): Cfg[] =>
      Array.isArray(getPath(this.cfg, f.key)) ? (getPath(this.cfg, f.key) as Cfg[]) : [];
    const set = (next: Cfg[]) =>
      this.emit(setPath(this.cfg, f.key, next.length ? next : undefined));
    // a list inside a row (the services of a group) is edited as YAML: the ha-form object selector
    const item = (f.item ?? []).map((x) =>
      x.kind === 'list' ? { ...x, kind: 'object' as const } : x,
    );
    rows().forEach((_row, i) => {
      const d = document.createElement('details');
      d.innerHTML = `<summary>${esc(f.itemLabel ?? 'Row')} ${i + 1}</summary>`;
      const inner = document.createElement('div');
      inner.className = 'inner';
      inner.append(
        this.form(
          item,
          () => rows()[i] ?? {},
          (k, v) => set(rows().map((r, j) => (j === i ? setPath(r, k, v) : r))),
        ),
      );
      const bar = document.createElement('div');
      bar.className = 'row-actions';
      const btn = (text: string, fn: () => void, cls = 'small') => {
        const b = document.createElement('button');
        b.className = cls;
        b.textContent = text;
        b.addEventListener('click', fn);
        bar.append(b);
      };
      const move = (to: number) => {
        const next = rows().slice();
        const [r] = next.splice(i, 1);
        next.splice(to, 0, r);
        set(next);
        this.render();
      };
      if (i > 0) btn('Move up', () => move(i - 1));
      if (i < rows().length - 1) btn('Move down', () => move(i + 1));
      btn(
        'Remove',
        () => {
          set(rows().filter((_, j) => j !== i));
          this.render();
        },
        'small danger',
      );
      inner.append(bar);
      d.append(inner);
      wrap.append(d);
    });
    const add = document.createElement('button');
    add.className = 'small';
    add.textContent = `Add ${(f.itemLabel ?? 'row').toLowerCase()}`;
    add.addEventListener('click', () => {
      set([...rows(), {}]);
      this.render();
    });
    wrap.append(add);
    return wrap;
  }
}

const hint = (text: string): HTMLElement => {
  const d = document.createElement('div');
  d.className = 'hint';
  d.textContent = text;
  return d;
};

/** Defaults of fields that have one and no value yet, so the form shows them (a boolean `visible` starts on). */
function defaultsOf(fields: readonly FieldSpec[], cfg: unknown): Record<string, unknown> {
  return Object.fromEntries(
    fields
      .filter((f) => f.default !== undefined && getPath(cfg, f.key) === undefined)
      .map((f) => [f.key, f.default]),
  );
}

if (!customElements.get('doshy-editor')) customElements.define('doshy-editor', DoshyEditor);
