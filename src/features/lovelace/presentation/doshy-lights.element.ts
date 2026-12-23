import { LIGHTS_SPEC } from '@/features/lovelace/domain/doshy-lights.spec';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import type { Hass } from '@/features/lovelace/domain/lovelace-hass.model';
import { cx, esc } from '@/features/lovelace/domain/lovelace-html.utils';
import {
  countOn,
  countText,
  masterPlan,
  pctOf,
  sortLights,
  type LightSort,
} from '@/features/lovelace/domain/lovelace-home-light.utils';
import { parseRows, type RowConfig } from '@/features/lovelace/domain/lovelace-home-rows.utils';
import { haptic } from '@/features/lovelace/presentation/actions.runtime';
import { defineCard } from '@/features/lovelace/presentation/card-define.runtime';
import {
  DoshyBase,
  type CardConfig,
  type DragHandler,
} from '@/features/lovelace/presentation/doshy-base.element';
import { AreaWatch } from '@/features/lovelace/presentation/lovelace-home-area.runtime';
import { LightControls } from '@/features/lovelace/presentation/lovelace-home-light.runtime';
import { ORB_CSS } from '@/features/lovelace/presentation/lovelace-home-orb.constants';
import {
  orbAria,
  orbLevelText,
  orbModel,
  orbParts,
  orbVars,
  type OrbModel,
} from '@/features/lovelace/presentation/lovelace-home-orb.runtime';
import {
  PICKER_CSS,
  pickerHtml,
  tuneButton,
} from '@/features/lovelace/presentation/lovelace-home-picker.runtime';
import { runRowAction } from '@/features/lovelace/presentation/lovelace-home-row.runtime';

type Layout = 'orbs' | 'list' | 'chips' | 'grid';
type LightsConfig = CardConfig & {
  entities?: unknown;
  area?: string;
  layout?: Layout;
  sort?: LightSort;
  orb_size?: number;
  columns?: number;
  drag_to_dim?: boolean;
  glow_pulse?: boolean;
  show_names?: boolean;
  show_state?: boolean;
  show_count?: boolean;
  show_master?: boolean;
  picker?: 'off' | 'button';
};
type Gesture = 'tap_action' | 'hold_action' | 'double_tap_action';

const SETTLE_MS = 2500;
const CSS = `${ORB_CSS}${PICKER_CSS}
.lights { display: flex; flex-direction: column; gap: var(--dc-gap); container-type: inline-size; }
.lights .dc-head { flex-wrap: wrap; }
.lights .dc-title { flex: 1 1 8em; white-space: normal; overflow-wrap: anywhere; }
.rows .li-name, .tiles .li-name { white-space: normal; overflow-wrap: anywhere; }
.rows .li-level, .tiles .li-level { overflow-wrap: anywhere; }
@container (max-width: 200px) { .tiles { grid-template-columns: minmax(0, 1fr); } }
.master { cursor: pointer; margin-left: auto; transition: background .25s, border-color .25s; }
.master.on { background: rgb(var(--ml-accent-rgb) / .2); border-color: rgb(var(--ml-accent-rgb) / .5); }
.master[data-act] { font-family: inherit; color: inherit; }
.dc-head .dc-icon { --dc-size: 22px; }
`;

class DoshyLights extends DoshyBase<LightsConfig> {
  static override spec = LIGHTS_SPEC;

  private readonly area = new AreaWatch();
  private open: string | null = null;
  private readonly settling = new Map<string, { pct: number; until: number }>();
  private readonly controls = new LightControls({
    hass: () => this.hass,
    call: (domain, service, data, target) => this.call(domain, service, data, target),
    hold: (busy) => {
      this.busy = busy;
      if (!busy) this.requestPaint();
    },
    settled: (entity, pct) => this.settle(entity, pct),
    level: (entity) => {
      const st = this.hass?.states[entity];
      return this.pendingPct(entity) ?? pctOf(st) ?? (st?.state === 'on' ? 100 : null);
    },
  });

  constructor() {
    super();
    this.controls.bindPicker(this.shell);
    this.shell.addEventListener('keydown', (e) => this.controls.key(e as KeyboardEvent));
    this.shell.addEventListener('click', (e) => this.tune(e));
  }

  protected override extraCss(): string {
    return CSS;
  }

  override set hass(h: Hass) {
    if (this.cfg && this.area.update(h, this.cfg.area)) this.setConfig(this.cfg);
    super.hass = h;
  }
  override get hass(): Hass | undefined {
    return super.hass;
  }

  protected override entityIds(): string[] {
    return [...super.entityIds(), ...this.rows().map((r) => r.entity)];
  }

  protected override onConfig(): void {
    this.open = null;
  }

  private rows(): RowConfig[] {
    return parseRows(this.cfg.entities, this.area.groups.lights);
  }

  private settle(entity: string, pct: number): void {
    this.settling.set(entity, { pct, until: Date.now() + SETTLE_MS });
    window.setTimeout(() => this.requestPaint(), SETTLE_MS + 50);
  }

  /** The brightness just set, until Home Assistant says the same (or the time is up). */
  private pendingPct(entity: string): number | undefined {
    const s = this.settling.get(entity);
    if (!s) return undefined;
    const reported = pctOf(this.hass?.states[entity]);
    if (Date.now() > s.until || (reported !== null && Math.abs(reported - s.pct) <= 2)) {
      this.settling.delete(entity);
      return undefined;
    }
    return s.pct;
  }

  private tune(e: Event): void {
    const id = (e.target as Element | null)?.closest<HTMLElement>('[data-tune]')?.dataset.tune;
    if (!id) return;
    this.open = this.open === id ? null : id;
    this.requestPaint();
  }

  protected override dragHandler(id: string, el: HTMLElement): DragHandler | null {
    const entity = el.dataset.entity;
    if (id !== 'orb' || !entity || !el.hasAttribute('data-drag')) return null;
    const st = this.hass?.states[entity];
    return this.controls.dimDrag(
      el,
      entity,
      pctOf(st) ?? (st?.state === 'on' ? 100 : 0),
      st?.state === 'on',
    );
  }

  protected override fire(id: string, entity: string | undefined, kind: Gesture): void {
    if (id === 'master' && !this.cfg.elements?.master?.[kind]) {
      if (kind === 'tap_action') this.switchAll();
      return;
    }
    const own =
      id === 'orb' && entity && kind !== 'double_tap_action'
        ? this.rows().find((r) => r.entity === entity)?.[kind]
        : undefined;
    if (own && entity) runRowAction(this, this.hass, own, entity, kind === 'hold_action');
    else super.fire(id, entity, kind);
  }

  private switchAll(): void {
    const states = this.hass?.states;
    if (!states) return;
    const plan = masterPlan(
      states,
      this.rows().map((r) => r.entity),
    );
    if (!plan.entities.length) return;
    haptic();
    this.call('homeassistant', plan.service, {}, { entity_id: plan.entities });
  }

  private item(ctx: CardContext, m: OrbModel, layout: Layout, index: number): string {
    const c = this.cfg;
    const drag = c.drag_to_dim !== false && m.dim && layout !== 'chips' && !m.gone;
    const axis = layout === 'orbs' ? 'y' : 'x';
    const showName = c.show_names !== false && ctx.visible('name', m.id);
    const showLevel = c.show_state !== false && ctx.visible('level', m.id);
    const text = `<span class="li-text">${showName ? `<span ${ctx.at('name', 'li-name', m.id)}>${ctx.text('name', m.name, m.id)}</span>` : ''}${showLevel ? `<span ${ctx.at('level', 'li-level', m.id)}>${ctx.text('level', orbLevelText(m), m.id)}</span>` : ''}</span>`;
    const act = `<div class="act" ${ctx.act('orb', m.id)} aria-label="${esc(orbAria(m))}" aria-pressed="${m.on}" ${drag ? `data-drag data-axis="${axis}"` : ''}>${orbParts(ctx, m, layout !== 'chips')}${showName || showLevel ? text : ''}</div>`;
    const tune = c.picker === 'button' ? tuneButton(ctx, m, this.open === m.id) : '';
    const surface = ctx.at(
      'row',
      cx('li', layout, m.on && 'on', m.gone && 'gone'),
      m.id,
      orbVars(m, (index % 5) * 0.55),
    );
    return `<div ${surface} data-key="${esc(m.id)}">${act}${tune}</div>`;
  }

  protected override content(ctx: CardContext): string {
    const c = this.cfg;
    const rows = sortLights(this.rows(), ctx.states, c.sort);
    const layout: Layout =
      (['orbs', 'list', 'chips', 'grid'] as const).find((l) => l === c.layout) ?? 'orbs';
    if (!rows.length)
      return `<div class="dc-empty">${c.area && !this.area.name ? `No area called "${esc(c.area)}" found. Check the area name in Home Assistant.` : 'No lights yet. Add some in the editor, or give an area.'}</div>`;
    const models = rows.map((r) => orbModel(ctx, r, this.pendingPct(r.entity)));
    const count = countOn(
      ctx.states,
      models.map((m) => m.id),
    );
    const plan = masterPlan(
      ctx.states,
      models.map((m) => m.id),
    );
    const title = c.name ? ctx.text('title', c.name) : '';
    const icon = c.icon ? ctx.icon('title') : '';
    const showCount = c.show_count !== false && ctx.visible('count');
    const showMaster = c.show_master !== false && models.length > 1 && ctx.visible('master');
    const head =
      title || icon || showCount || showMaster
        ? `<div class="dc-head">${icon}${title ? `<div ${ctx.at('title', 'dc-title')}>${title}</div>` : '<div class="dc-grow"></div>'}${showCount ? `<span ${ctx.at('count', 'dc-label dc-value')}>${ctx.text('count', countText(count))}</span>` : ''}${showMaster ? `<button type="button" ${ctx.at('master', cx('dc-chip', 'master', plan.service === 'turn_off' && 'on'))} ${ctx.act('master')} aria-label="${plan.service === 'turn_off' ? 'Turn all lights off' : 'Turn all lights on'}">${plan.service === 'turn_off' ? 'All off' : 'All on'}</button>` : ''}</div>`
        : '';
    const items = models.map((m, i) => this.item(ctx, m, layout, i)).join('');
    const size = Math.max(36, Math.min(120, Number(c.orb_size) || 64));
    const cols = Math.max(1, Math.min(6, Math.round(Number(c.columns) || 2)));
    const wrap = { orbs: 'orbs', list: 'rows', chips: 'chips', grid: 'tiles' }[layout];
    const open =
      this.open && c.picker === 'button' ? models.find((m) => m.id === this.open) : undefined;
    const panel = open ? pickerHtml(ctx, open) : '';
    return `<div class="lights ${c.glow_pulse === false ? '' : 'pulse'}">${head}<div class="${wrap}" style="--orb-size:${size}px;--cols:${cols}">${items}</div>${panel}</div>`;
  }
}

defineCard(DoshyLights);
