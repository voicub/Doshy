import {
  conditionEntities,
  conditionsMet,
} from '@/features/lovelace/domain/lovelace-visibility.utils';
import {
  hasAction,
  isDoubleTap,
  planAction,
  HOLD_MS,
  DOUBLE_TAP_MS,
  TAP_SLOP,
} from '@/features/lovelace/domain/lovelace-actions.utils';
import type {
  ActionConfig,
  DoshyBaseConfig,
} from '@/features/lovelace/domain/lovelace-config.model';
import { CardContext, type ContextEnv } from '@/features/lovelace/domain/lovelace-context.utils';
import type { Hass, HassUnsub } from '@/features/lovelace/domain/lovelace-hass.model';
import { entityRefs } from '@/features/lovelace/domain/lovelace-entity.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import { HA_LOOK } from '@/features/lovelace/domain/lovelace-ha-look.utils';
import { withStatusVars } from '@/features/lovelace/domain/lovelace-ha-status.utils';
import { cardLook, type CardLook } from '@/features/lovelace/domain/lovelace-look.utils';
import { stubConfig, validateConfig } from '@/features/lovelace/domain/lovelace-schema.utils';
import type { CardSpec } from '@/features/lovelace/domain/lovelace-spec.model';
import { runAction, haptic } from '@/features/lovelace/presentation/actions.runtime';
import { BASE_CSS } from '@/features/lovelace/presentation/base-styles.constants';
import { patchHtml } from '@/features/lovelace/presentation/dom-patch.utils';
import { gateHover } from '@/features/lovelace/presentation/css-hover.utils';
import {
  haThemeReader,
  type HaThemeReader,
} from '@/features/lovelace/presentation/ha-theme.runtime';
import {
  defaultsLook,
  loadDefaults,
  onDefaults,
} from '@/features/lovelace/presentation/defaults.runtime';

/**
 * The base class of every Doshy card (docs/lovelace-cards.md, "The kit"). A card extends it, declares a static `spec` (fields, elements, stub, grid), implements `content()`
 * (returns HTML for the body from a CardContext) and optionally `dragHandler()` and `afterPaint()`. The base does the rest: config validation with plain errors, painting only
 * when a watched entity changed (and only while on screen), the Look, element styles and rules, text templates, Jinja through Home Assistant, tap/hold/double tap actions,
 * drag handling, sizes for the masonry and sections views, theme and performance tier, and the editor entry points. The shadow root holds one `ha-card` (so card_mod works).
 */

export type CardConfig = DoshyBaseConfig & Record<string, unknown>;

export type View = {
  /** px, of the card */ width: number;
  height: number;
  look: CardLook;
  /** animations and live effects may run */ animated: boolean;
  dark: boolean;
};

/** A drag on an element: `move` gets the travel from where the press started, `end` says whether it was a drag at all. */
export type DragHandler = {
  start?(e: PointerEvent): void;
  move(dx: number, dy: number, e: PointerEvent): void;
  end(e: PointerEvent): void;
};

type Press = {
  id: string;
  entity?: string;
  x: number;
  y: number;
  moved: boolean;
  dragging: boolean;
  holdFired: boolean;
  drag: DragHandler | null;
  hold?: number;
};

const mq = (q: string): boolean =>
  typeof matchMedia === 'function' ? matchMedia(q).matches : false;
const MAX_JINJA = 40;

export abstract class DoshyBase<C extends CardConfig = CardConfig> extends HTMLElement {
  static spec: CardSpec;

  protected cfg!: C;
  protected hassObj?: Hass;
  protected readonly shell: HTMLElement;
  protected readonly body: HTMLElement;
  protected width = 0;
  protected height = 0;
  /** while true (a drag is running) the card does not repaint; it paints once when it ends */ protected busy = false;

  private pending = false;
  private dirty = false;
  private onScreen = true;
  private watched: string[] = [];
  private press: Press | null = null;
  private lastTap: { id: string; at: number } | null = null;
  private singleTap?: number;
  private readonly timers = new Set<number>();
  private readonly jinja = new Map<string, string>();
  private readonly jinjaSubs = new Map<string, Promise<HassUnsub>>();
  private ro?: ResizeObserver;
  private io?: IntersectionObserver;
  private offDefaults?: () => void;
  private readonly tip: HTMLElement;
  private readonly haTheme: HaThemeReader;
  private tipTimer?: number;
  private readonly counted = new WeakMap<Element, { shown: number; raf?: number }>();
  /** CSS for the tooltip (a card sets it from its `tooltip` element style while it renders) */ protected tipCss =
    '';

  constructor() {
    super();
    const root = this.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = withStatusVars(gateHover(BASE_CSS + this.extraCss()));
    this.shell = document.createElement('ha-card');
    this.shell.className = 'dc';
    this.shell.setAttribute('part', 'card');
    this.body = document.createElement('div');
    this.body.className = 'dc-body';
    this.tip = document.createElement('div');
    this.tip.className = 'dc-tip';
    this.tip.setAttribute('part', 'tooltip');
    this.tip.hidden = true;
    const probe = document.createElement('span');
    probe.setAttribute(
      'style',
      'position:absolute;width:0;height:0;visibility:hidden;pointer-events:none',
    );
    probe.setAttribute('aria-hidden', 'true');
    this.shell.append(this.body, this.tip, probe);
    this.haTheme = haThemeReader(this, probe);
    root.append(style, this.shell);
    this.shell.addEventListener('pointerdown', (e) => this.down(e as PointerEvent));
    this.shell.addEventListener('keydown', (e) => this.key(e as KeyboardEvent));
    this.shell.addEventListener('pointermove', (e) => this.hover(e as PointerEvent));
    this.shell.addEventListener('pointerleave', () => this.hideTip());
    this.shell.addEventListener('contextmenu', (e) => this.menu(e));
  }

  // ---- what a card provides ------------------------------------------------------------------------------------------------------

  /** The markup of the card body. Escape every dynamic value (`esc`, or the ctx helpers which already do). */
  protected abstract content(ctx: CardContext, view: View): string;
  /** Extra CSS for this card (the base sheet is always there). */
  protected extraCss(): string {
    return '';
  }
  /** Called after every paint: wire canvases, tooltips, read measurements. Do not rebuild what `content()` renders. */
  protected afterPaint(_ctx: CardContext, _view: View): void {}
  /** A drag on a `[data-act]` element, or null when it does not drag. */
  protected dragHandler(_id: string, _el: HTMLElement, _e: PointerEvent): DragHandler | null {
    return null;
  }
  /** The config has changed: reset anything the card caches. */
  protected onConfig(_cfg: C): void {}
  /** The entities whose changes repaint the card: the ones its config names (override to add what the card reads from elsewhere). */
  protected entityIds(): string[] {
    const c = this.cfg;
    return [
      c.entity,
      ...entityRefs(c.entities),
      ...entityRefs(c.series),
      ...(c.rules ?? []).map((r) => r.entity),
      ...conditionEntities(c.visibility),
    ].filter((x): x is string => typeof x === 'string');
  }

  // ---- Lovelace card API -----------------------------------------------------------------------------------------------------------

  static getStubConfig(hass?: Hass): Record<string, unknown> {
    return stubConfig(this.spec, hass);
  }

  static async getConfigElement(): Promise<HTMLElement> {
    return document.createElement('doshy-editor');
  }

  setConfig(config: unknown): void {
    const spec = (this.constructor as typeof DoshyBase).spec;
    const problems = validateConfig(spec, config);
    if (problems.length) throw new Error(problems.slice(0, 4).join(' '));
    this.cfg = { ...(config as C) };
    this.watched = this.entityIds();
    this.jinja.clear();
    this.onConfig(this.cfg);
    this.requestPaint();
  }

  set hass(h: Hass) {
    const prev = this.hassObj;
    this.hassObj = h;
    if (!prev) loadDefaults(h);
    if (
      !prev ||
      prev.themes?.darkMode !== h.themes?.darkMode ||
      prev.themes?.theme !== h.themes?.theme ||
      prev.selectedTheme !== h.selectedTheme ||
      prev.language !== h.language ||
      this.watched.some((id) => prev.states[id] !== h.states[id])
    )
      this.requestPaint();
  }
  get hass(): Hass | undefined {
    return this.hassObj;
  }

  getCardSize(): number {
    return Math.max(
      1,
      Math.round((this.height || (this.constructor as typeof DoshyBase).spec.grid.rows * 56) / 50),
    );
  }

  /**
   * Sections view sizing. `rows` is `auto`: the card takes the height of its content. A fixed number of rows clips the card whenever its content is taller, and the content's
   * height depends on the width the card gets (a phone shows a 12 column card about 360 px wide), so no number is right. A dashboard that sets `grid_options` keeps its own.
   */
  getGridOptions(): Record<string, number | 'auto'> {
    const g = (this.constructor as typeof DoshyBase).spec.grid;
    return {
      columns: g.columns,
      rows: 'auto',
      ...(g.minColumns ? { min_columns: g.minColumns } : {}),
      ...(g.minRows ? { min_rows: g.minRows } : {}),
    };
  }

  connectedCallback(): void {
    this.ro = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (!r) return;
      if (Math.abs(r.width - this.width) > 1 || Math.abs(r.height - this.height) > 1) {
        this.width = r.width;
        this.height = r.height;
        this.requestPaint();
      }
    });
    this.ro.observe(this);
    this.io = new IntersectionObserver((entries) => {
      this.onScreen = entries.some((e) => e.isIntersecting);
      if (this.onScreen && this.dirty) this.requestPaint();
    });
    this.io.observe(this);
    this.offDefaults = onDefaults(() => this.requestPaint());
    this.requestPaint();
  }

  disconnectedCallback(): void {
    this.ro?.disconnect();
    this.io?.disconnect();
    this.offDefaults?.();
    this.timers.forEach((t) => window.clearInterval(t));
    this.timers.clear();
    window.clearTimeout(this.singleTap);
    for (const sub of this.jinjaSubs.values()) void sub.then((u) => u()).catch(() => undefined);
    this.jinjaSubs.clear();
  }

  // ---- helpers for cards -----------------------------------------------------------------------------------------------------------

  protected requestPaint(): void {
    if (this.pending) return;
    this.pending = true;
    requestAnimationFrame(() => this.paint());
  }

  /** Repaint every `ms` while the card is on screen (clocks, progress bars) and `when` (default: always) holds. Cleared when the card leaves the page. */
  protected every(ms: number, when: () => boolean = () => true): void {
    this.timers.add(window.setInterval(() => this.onScreen && when() && this.requestPaint(), ms));
  }

  protected call(
    domain: string,
    service: string,
    data?: Record<string, unknown>,
    target?: Record<string, unknown>,
  ): void {
    void this.hassObj
      ?.callService(domain, service, data, target)
      .catch((e: unknown) => console.error(`doshy: ${domain}.${service} failed`, e));
  }

  protected moreInfo(entityId: string): void {
    this.dispatchEvent(
      new CustomEvent('hass-more-info', { detail: { entityId }, bubbles: true, composed: true }),
    );
  }

  protected get spec(): CardSpec {
    return (this.constructor as typeof DoshyBase).spec;
  }

  // ---- painting --------------------------------------------------------------------------------------------------------------------

  private paint(): void {
    this.pending = false;
    const hass = this.hassObj;
    if (!this.cfg || !hass) return;
    if (this.busy || !this.onScreen) {
      this.dirty = true;
      return;
    }
    this.dirty = false;
    const shown = conditionsMet(this.cfg.visibility, {
      states: hass.states,
      user: hass.user,
      media: mq,
    });
    this.hidden = !shown;
    if (!shown) return;
    const dark = hass.themes?.darkMode ?? mq('(prefers-color-scheme: dark)');
    const lowPower = (navigator.hardwareConcurrency ?? 8) <= 2;
    const look = cardLook(
      this.cfg,
      {
        dark,
        reducedMotion: mq('(prefers-reduced-motion: reduce)'),
        lowPower,
        ha: () => this.haTheme(dark),
      },
      defaultsLook(),
    );
    const env: ContextEnv = {
      stateIcon: !!customElements.get('ha-state-icon'),
      jinja: this.jinja,
      wanted: new Map(),
      locale: hass.locale?.language ?? hass.language,
      format: hass.formatEntityState ? (st) => hass.formatEntityState!(st) : undefined,
    };
    const ctx = new CardContext(this.cfg, hass.states, this.spec, env);
    const view: View = {
      width: this.width || this.clientWidth,
      height: this.height || this.clientHeight,
      look,
      animated: look.attrs['data-dc-anim'] === '1',
      dark,
    };
    const minH = this.cfg.height
      ? `min-height:${Math.max(40, Math.min(1600, Number(this.cfg.height) || 0))}px;`
      : '';
    this.shell.setAttribute('style', `${look.css};${minH}${ctx.css('card')}`);
    for (const [k, v] of Object.entries(look.attrs)) this.shell.setAttribute(k, v);
    this.shell.setAttribute('class', `dc ${ctx.anim('card')}`.trim());
    // Home Assistant assigns `isPanel` onto the element (a panel view shows one card over the whole screen); read it, never declare a member of that name
    this.shell.toggleAttribute(
      'data-panel',
      (this as unknown as { isPanel?: boolean }).isPanel === true,
    );
    let html: string;
    try {
      html = this.content(ctx, view);
    } catch (e) {
      console.error(`doshy: ${this.spec.type} could not draw`, e);
      html = `<div class="dc-note">${esc(`${this.spec.name} could not draw: ${e instanceof Error ? e.message : String(e)}`)}</div>`;
    }
    patchHtml(this.body, look.preset === HA_LOOK ? withStatusVars(html) : html);
    this.body
      .querySelectorAll<HTMLElement & { hass?: Hass; stateObj?: unknown }>(
        'ha-state-icon[data-sti]',
      )
      .forEach((el) => {
        el.hass = hass;
        el.stateObj = hass.states[el.dataset.sti ?? ''];
      });
    this.syncJinja(env.wanted);
    this.countUp(view.animated, env.locale);
    try {
      this.afterPaint(ctx, view);
    } catch (e) {
      console.error(`doshy: ${this.spec.type} afterPaint failed`, e);
    }
  }

  private syncJinja(wanted: Map<string, { template: string; entity?: string }>): void {
    const hass = this.hassObj;
    if (!hass?.connection) return;
    for (const [key, w] of wanted) {
      if (this.jinjaSubs.has(key) || this.jinjaSubs.size >= MAX_JINJA) continue;
      const sub = hass.connection.subscribeMessage<{ result: unknown }>(
        (msg) => {
          const text = String(msg.result ?? '');
          if (this.jinja.get(key) !== text) {
            this.jinja.set(key, text);
            this.requestPaint();
          }
        },
        {
          type: 'render_template',
          template: w.template,
          variables: { entity_id: w.entity ?? '' },
          timeout: 3,
          report_errors: false,
        },
      );
      sub.catch(() => this.jinjaSubs.delete(key));
      this.jinjaSubs.set(key, sub);
    }
    for (const [key, sub] of this.jinjaSubs)
      if (!wanted.has(key)) {
        void sub.then((u) => u()).catch(() => undefined);
        this.jinjaSubs.delete(key);
        this.jinja.delete(key);
      }
  }

  // ---- tooltips and numbers -------------------------------------------------------------------------------------------------------

  /** Any element with `data-tip="Title\nline"` (and optionally `data-tip-color`) shows a tooltip on hover and on touch: pie slices, bars, cells, gauge arcs. */
  private hover(e: PointerEvent): void {
    if (e.pointerType === 'touch') return;
    const el = (e.target as Element | null)?.closest<HTMLElement>('[data-tip]');
    if (!el) return this.hideTip();
    this.showTip(el, e.clientX, e.clientY);
  }

  protected showTip(el: HTMLElement, x: number, y: number): void {
    const lines = (el.dataset.tip ?? '').split('\n').filter(Boolean);
    if (!lines.length) return this.hideTip();
    this.tip.replaceChildren(
      ...lines.map((l, i) => {
        const d = document.createElement('div');
        d.textContent = l;
        if (i === 0) d.className = 'dc-tip-title';
        return d;
      }),
    );
    const color = el.dataset.tipColor;
    this.tip.style.cssText = `${this.tipCss};${color ? `border-left:3px solid ${color.replace(/[;{}"']/g, '')}` : ''}`;
    this.tip.hidden = false;
    const r = this.shell.getBoundingClientRect();
    const w = this.tip.offsetWidth;
    const h = this.tip.offsetHeight;
    const left = Math.max(4, Math.min(r.width - w - 4, x - r.left + 12));
    const top = y - r.top - h - 10 < 4 ? y - r.top + 16 : y - r.top - h - 10;
    this.tip.style.left = `${left}px`;
    this.tip.style.top = `${top}px`;
  }

  protected hideTip(): void {
    this.tip.hidden = true;
  }

  /** A touch shows the tooltip of what it touched for a moment (there is no hover on a phone). */
  private touchTip(e: PointerEvent): void {
    if (e.pointerType !== 'touch') return;
    const el = (e.target as Element | null)?.closest<HTMLElement>('[data-tip]');
    window.clearTimeout(this.tipTimer);
    if (!el) return this.hideTip();
    this.showTip(el, e.clientX, e.clientY);
    this.tipTimer = window.setTimeout(() => this.hideTip(), 2600);
  }

  /** `<span data-count="1480" data-dec="0" data-keep>1480</span>` counts from what it showed to the new value (at once under Eco). */
  private countUp(animated: boolean, locale?: string): void {
    for (const el of this.body.querySelectorAll<HTMLElement>('[data-count]')) {
      const to = Number(el.dataset.count);
      if (!Number.isFinite(to)) continue;
      const dec = Math.max(0, Math.min(6, Number(el.dataset.dec ?? 0)));
      const fmt = (v: number) =>
        new Intl.NumberFormat(locale, {
          minimumFractionDigits: dec,
          maximumFractionDigits: dec,
        }).format(v);
      const rec = this.counted.get(el);
      if (rec?.shown === to) continue;
      if (rec?.raf) cancelAnimationFrame(rec.raf);
      const from = rec ? rec.shown : 0;
      if (!animated || from === to) {
        el.textContent = fmt(to);
        this.counted.set(el, { shown: to });
        continue;
      }
      const t0 = performance.now();
      const state: { shown: number; raf?: number } = { shown: to };
      const step = (now: number) => {
        const k = Math.min(1, (now - t0) / 650);
        el.textContent = fmt(from + (to - from) * (1 - (1 - k) ** 3));
        if (k < 1) state.raf = requestAnimationFrame(step);
      };
      state.raf = requestAnimationFrame(step);
      this.counted.set(el, state);
    }
  }

  // ---- gestures --------------------------------------------------------------------------------------------------------------------

  /** The action for an element and gesture: its own setting, else the card level one, else the card's default for that element. */
  private actionFor(
    id: string,
    kind: 'tap_action' | 'hold_action' | 'double_tap_action',
  ): ActionConfig | undefined {
    const own = this.cfg.elements?.[id]?.[kind];
    if (own) return own;
    const card = this.cfg[kind] as ActionConfig | undefined;
    if (card) return card;
    if (kind === 'double_tap_action') return undefined;
    const field = kind === 'tap_action' ? 'tap' : 'hold';
    const spec = (name: string) => this.spec.elements.find((e) => e.id === name)?.[field];
    return spec(id) ?? spec('card');
  }

  protected fire(
    id: string,
    entity: string | undefined,
    kind: 'tap_action' | 'hold_action' | 'double_tap_action',
  ): void {
    const eid = entity || this.cfg.entity;
    const planned = planAction(
      this.actionFor(id, kind),
      undefined,
      eid,
      eid ? this.hassObj?.states[eid] : undefined,
    );
    if (planned.plan.kind === 'none') return;
    if (kind === 'hold_action') haptic();
    void runAction(this, this.hassObj, planned).catch((e: unknown) =>
      console.error('doshy: action failed', e),
    );
  }

  private down(e: PointerEvent): void {
    this.touchTip(e);
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const el = (e.target as Element | null)?.closest<HTMLElement>('[data-act]');
    if (!el || !this.shell.contains(el)) return;
    const id = el.dataset.act ?? 'card';
    const press: Press = {
      id,
      entity: el.dataset.entity,
      x: e.clientX,
      y: e.clientY,
      moved: false,
      dragging: false,
      holdFired: false,
      drag: this.dragHandler(id, el, e),
    };
    this.press = press;
    if (hasAction(this.actionFor(id, 'hold_action')) || press.drag)
      press.hold = window.setTimeout(() => {
        if (this.press !== press || press.moved) return;
        press.holdFired = true;
        this.fire(id, press.entity, 'hold_action');
      }, HOLD_MS);
    const move = (ev: PointerEvent) => this.move(press, ev);
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      this.up(press, ev, ev.type === 'pointercancel');
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  private move(p: Press, e: PointerEvent): void {
    if (this.press !== p) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    if (!p.moved && Math.hypot(dx, dy) > TAP_SLOP) {
      p.moved = true;
      window.clearTimeout(p.hold);
      if (p.drag) {
        p.dragging = true;
        this.busy = true;
        p.drag.start?.(e);
      }
    }
    if (p.dragging) p.drag?.move(dx, dy, e);
  }

  private up(p: Press, e: PointerEvent, cancelled: boolean): void {
    window.clearTimeout(p.hold);
    if (this.press === p) this.press = null;
    if (p.dragging) {
      p.drag?.end(e);
      this.busy = false;
      if (this.dirty) this.requestPaint();
      return;
    }
    if (cancelled || p.moved || p.holdFired) return;
    const id = p.id;
    if (!hasAction(this.actionFor(id, 'double_tap_action'))) {
      this.fire(id, p.entity, 'tap_action');
      return;
    }
    const now = Date.now();
    if (this.lastTap?.id === id && isDoubleTap(this.lastTap.at, now)) {
      window.clearTimeout(this.singleTap);
      this.lastTap = null;
      this.fire(id, p.entity, 'double_tap_action');
      return;
    }
    this.lastTap = { id, at: now };
    window.clearTimeout(this.singleTap);
    this.singleTap = window.setTimeout(() => {
      this.lastTap = null;
      this.fire(id, p.entity, 'tap_action');
    }, DOUBLE_TAP_MS);
  }

  /** A long press on a touch screen ends in a context menu on some browsers (Android's copy and image menus): a hold action owns the long press, so the menu stays away. */
  private menu(e: MouseEvent): void {
    if (!mq('(pointer: coarse)')) return;
    const el = (e.target as Element | null)?.closest<HTMLElement>('[data-act]');
    if (el && hasAction(this.actionFor(el.dataset.act ?? 'card', 'hold_action')))
      e.preventDefault();
  }

  private key(e: KeyboardEvent): void {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const el = (e.target as Element | null)?.closest<HTMLElement>('[data-act]');
    if (!el) return;
    e.preventDefault();
    this.fire(el.dataset.act ?? 'card', el.dataset.entity, 'tap_action');
  }
}
