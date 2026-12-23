import { TICKER_SPEC } from '@/features/lovelace/domain/doshy-ticker.spec';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import type { Hass, HassUnsub } from '@/features/lovelace/domain/lovelace-hass.model';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import { colorValue } from '@/features/lovelace/domain/lovelace-style.utils';
import {
  DEFAULT_ICON,
  agoText,
  applyNotificationMessage,
  buildTickerItems,
  sortTickerItems,
  worstSeverity,
  type AlertRow,
  type NoteRow,
  type NotificationMap,
  type Severity,
  type TickerItem,
  type TickerSort,
} from '@/features/lovelace/domain/lovelace-misc-ticker.utils';
import { defineCard } from '@/features/lovelace/presentation/card-define.runtime';
import {
  DoshyBase,
  type CardConfig,
  type View,
} from '@/features/lovelace/presentation/doshy-base.element';
import { AlignedTick } from '@/features/lovelace/presentation/lovelace-misc-tick.runtime';
import { TICKER_CSS } from '@/features/lovelace/presentation/lovelace-misc-ticker-styles.constants';

type TickerConfig = CardConfig & {
  mode?: 'list' | 'rotate';
  sort?: TickerSort;
  max_items?: number;
  rotate_seconds?: number;
  show_count?: boolean;
  show_time?: boolean;
  all_clear_text?: string;
  alerts?: AlertRow[];
  notes?: NoteRow[];
  notifications?: boolean;
  notification_severity?: Severity;
  entities?: string[];
  check_unavailable?: boolean;
  check_battery?: boolean;
  battery_below?: number;
  check_open?: boolean;
  open_minutes?: number;
  text_unavailable?: string;
  text_battery?: string;
  text_open?: string;
};

const MAX_ROTATING = 20;
const MARQUEE_PX_PER_S = 45;
const MARQUEE_MIN_PX = 520;
const META_MIN_PX = 260;
const WRAP_ALL_PX = 420;
const MARQUEE_PAUSE_MS = 1800;
const MINUTE = 60_000;

class DoshyTicker extends DoshyBase<TickerConfig> {
  static override spec = TICKER_SPEC;

  private notes: NotificationMap = {};
  private sub?: Promise<HassUnsub | undefined>;
  private index = 0;
  private rotateTimer?: number;
  private holdMs = 0;
  private readonly minute = new AlignedTick();

  constructor() {
    super();
    this.shell.addEventListener('click', (e) => this.clicked(e));
  }

  protected override extraCss(): string {
    return TICKER_CSS;
  }

  protected override entityIds(): string[] {
    const c = this.cfg;
    return [
      ...super.entityIds(),
      ...(c.alerts ?? []).map((a) => a.entity),
      ...(c.notes ?? []).map((n) => n.entity),
      ...(c.entities ?? []),
    ].filter((x): x is string => typeof x === 'string');
  }

  protected override onConfig(cfg: TickerConfig): void {
    this.index = 0;
    if (cfg.notifications === false) this.unsubscribe();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.minute.stop();
    window.clearTimeout(this.rotateTimer);
    this.rotateTimer = undefined;
    this.unsubscribe();
  }

  // ---- Home Assistant notifications ---------------------------------------------------------------------------------------------------

  private subscribe(hass: Hass): void {
    if (this.sub || this.cfg.notifications === false || !hass.connection) return;
    this.sub = hass.connection
      .subscribeMessage<unknown>(
        (msg) => {
          this.notes = applyNotificationMessage(this.notes, msg);
          this.requestPaint();
        },
        { type: 'persistent_notification/subscribe' },
      )
      .catch((e: unknown) => {
        console.warn('doshy-ticker: could not subscribe to notifications', e);
        return undefined;
      });
  }

  private unsubscribe(): void {
    const sub = this.sub;
    this.sub = undefined;
    this.notes = {};
    void sub?.then((off) => off?.()).catch(() => undefined);
  }

  private clicked(e: Event): void {
    const el = (e.target as Element | null)?.closest<HTMLElement>('[data-dismiss], [data-next]');
    if (!el) return;
    if (el.dataset.next !== undefined) {
      this.index += 1;
      this.requestPaint();
      return;
    }
    const id = el.dataset.dismiss ?? '';
    const { [id]: _gone, ...rest } = this.notes;
    this.notes = rest;
    this.requestPaint();
    this.call('persistent_notification', 'dismiss', { notification_id: id });
  }

  // ---- drawing -------------------------------------------------------------------------------------------------------------------------

  private items(ctx: CardContext): TickerItem[] {
    const c = this.cfg;
    return sortTickerItems(
      buildTickerItems(ctx.states, {
        alerts: c.alerts,
        notes: c.notes,
        notifications: c.notifications === false ? [] : Object.values(this.notes),
        notificationSeverity: c.notification_severity,
        entities: c.entities,
        checkUnavailable: c.check_unavailable,
        checkBattery: c.check_battery,
        batteryBelow: c.battery_below,
        checkOpen: c.check_open,
        openMinutes: c.open_minutes,
        texts: { unavailable: c.text_unavailable, battery: c.text_battery, open: c.text_open },
        now: Date.now(),
      }),
      c.sort ?? 'newest',
    );
  }

  private color(ctx: CardContext, severity: Severity): string {
    return colorValue(ctx.style(severity).color) || 'var(--dc-accent)';
  }

  private iconOf(ctx: CardContext, item: TickerItem): string {
    const name =
      ctx.style('icon').icon ||
      item.icon ||
      ctx.style(item.severity).icon ||
      DEFAULT_ICON[item.severity];
    return `<span ${ctx.at('icon', 'dc-icon', item.entity)} part="icon"><ha-icon icon="${esc(name)}"></ha-icon></span>`;
  }

  private text(ctx: CardContext, item: TickerItem): string {
    return item.template ? esc(ctx.render(item.message, item.entity)) : esc(item.message);
  }

  private badge(ctx: CardContext, items: TickerItem[], asButton: boolean): string {
    if (this.cfg.show_count === false || !items.length || !ctx.visible('badge')) return '';
    const worst = worstSeverity(items);
    const tag = asButton ? 'button' : 'span';
    const attrs = asButton ? ' data-next aria-label="Next item" type="button"' : '';
    return `<${tag}${attrs} ${ctx.at('badge', `t-badge${worst === 'critical' ? ' crit' : ''}`, undefined, `--t-c:${this.color(ctx, worst)}`)}>${items.length}</${tag}>`;
  }

  private row(ctx: CardContext, item: TickerItem, now: number): string {
    const c = this.cfg;
    const act = item.entity ? ctx.act('item', item.entity) : '';
    const meta =
      c.show_time !== false && item.since !== undefined && ctx.visible('meta')
        ? `<span ${ctx.at('meta', 't-meta')}>${esc(agoText(item.since, now))}</span>`
        : '';
    const dismiss =
      item.notificationId && ctx.visible('dismiss')
        ? `<button type="button" data-dismiss="${esc(item.notificationId)}" aria-label="Dismiss" ${ctx.at('dismiss', 't-dismiss')}>&#215;</button>`
        : '';
    const body = `<div ${ctx.at('item', 't-item', item.entity, `--t-c:${this.color(ctx, item.severity)}`)} ${act}><span class="t-ic">${this.iconOf(ctx, item)}</span><div class="t-body"><div ${ctx.at('message', 't-msg', item.entity)}>${this.text(ctx, item)}</div></div>${meta}</div>`;
    return `<div class="t-row" data-key="${esc(item.id)}">${body}${dismiss}</div>`;
  }

  private clear(ctx: CardContext): string {
    if (!ctx.visible('clear')) return '';
    const icon = ctx.style('clear').icon || 'mdi:check-circle-outline';
    return `<div ${ctx.at('clear', 't-clear')}><span ${ctx.at('clear', 'dc-icon')}><ha-icon icon="${esc(icon)}"></ha-icon></span><span>${esc(ctx.render(this.cfg.all_clear_text || 'All clear'))}</span></div>`;
  }

  private header(ctx: CardContext, items: TickerItem[]): string {
    const c = this.cfg;
    if (!c.name && !c.icon && !items.length) return '';
    const icon = c.icon
      ? `<span ${ctx.at('title', 'dc-icon')}><ha-icon icon="${esc(c.icon)}"></ha-icon></span>`
      : '';
    const title =
      c.name && ctx.visible('title')
        ? `<span ${ctx.at('title', 't-title dc-ellipsis')}>${ctx.text('title', c.name)}</span>`
        : '<span class="t-title"></span>';
    return `<div class="t-head">${icon}${title}${this.badge(ctx, items, false)}</div>`;
  }

  private listMode(ctx: CardContext, items: TickerItem[], width: number): string {
    const max = Math.max(1, Math.round(this.cfg.max_items ?? 6));
    const now = Date.now();
    const shown = items
      .slice(0, max)
      .map((i) => this.row(ctx, i, now))
      .join('');
    const more = items.length > max ? `<div class="t-more">+${items.length - max} more</div>` : '';
    return `${this.header(ctx, items)}${items.length ? `<div class="t-list${width > 0 && width < META_MIN_PX ? ' compact' : ''}${width > 0 && width < WRAP_ALL_PX ? ' wrapall' : ''}">${shown}${more}</div>` : this.clear(ctx)}`;
  }

  private rotateMode(ctx: CardContext, items: TickerItem[], width: number): string {
    const wraps = width > 0 && width < MARQUEE_MIN_PX;
    if (!items.length) return this.clear(ctx);
    const list = items.slice(0, MAX_ROTATING);
    const cur = ((this.index % list.length) + list.length) % list.length;
    const now = Date.now();
    const lines = list.map((item, i) => {
      const meta =
        this.cfg.show_time !== false &&
        item.since !== undefined &&
        ctx.visible('meta') &&
        !(width > 0 && width < META_MIN_PX)
          ? `<span ${ctx.at('meta', 't-meta')}>${esc(agoText(item.since, now))}</span>`
          : '';
      const act = item.entity && i === cur ? ctx.act('item', item.entity) : '';
      return `<div data-key="${esc(item.id)}" ${ctx.at('item', `t-line${i === cur ? ' cur' : ''}`, item.entity, `--t-c:${this.color(ctx, item.severity)}`)} ${act}${i === cur ? '' : ' aria-hidden="true"'}><span class="t-ric">${this.iconOf(ctx, item)}</span><span ${ctx.at('message', 't-clip', item.entity)}><span class="t-text">${this.text(ctx, item)}</span></span>${meta}</div>`;
    });
    const title =
      this.cfg.name && ctx.visible('title')
        ? `<span ${ctx.at('title', 't-title dc-ellipsis')} style="flex:none;max-width:35%">${ctx.text('title', this.cfg.name)}</span>`
        : '';
    return `<div class="t-rotbar${wraps ? ' wraps' : ''}${width > 0 && width < META_MIN_PX ? ' narrow' : ''}">${title}<div class="t-rot" aria-live="polite">${lines.join('')}</div>${this.badge(ctx, list, true)}</div>`;
  }

  protected override content(ctx: CardContext, view: View): string {
    const items = this.items(ctx);
    return this.cfg.mode === 'rotate'
      ? this.rotateMode(ctx, items, view.width)
      : this.listMode(ctx, items, view.width);
  }

  // ---- after drawing: marquee, rotation, the minute tick -------------------------------------------------------------------------------

  protected override afterPaint(_ctx: CardContext, view: View): void {
    if (this.hassObj) this.subscribe(this.hassObj);
    this.minute.arm(MINUTE, () => this.requestPaint());
    if (this.cfg.mode !== 'rotate') return;
    const lines = this.body.querySelectorAll('.t-line');
    if (lines.length < 2 && !view.animated) return;
    this.holdMs = 0;
    const clip = this.body.querySelector<HTMLElement>('.t-line.cur .t-clip');
    const text = clip?.querySelector<HTMLElement>('.t-text');
    if (clip && text && view.animated && !this.body.querySelector('.t-rotbar.wraps')) {
      const overflow = text.scrollWidth - clip.clientWidth;
      if (overflow > 2) {
        clip.classList.add('marquee');
        const dur = (overflow + 12) / MARQUEE_PX_PER_S;
        clip.style.setProperty('--t-dur', `${dur.toFixed(2)}s`);
        clip.style.setProperty('--t-shift', `-${overflow + 12}px`);
        this.holdMs = dur * 1000 + MARQUEE_PAUSE_MS;
      }
    }
    if (!view.animated || lines.length < 2 || this.rotateTimer !== undefined) return;
    const wait = Math.max(this.holdMs, Math.max(2, this.cfg.rotate_seconds ?? 5) * 1000);
    this.rotateTimer = window.setTimeout(() => {
      this.rotateTimer = undefined;
      this.index += 1;
      this.requestPaint();
    }, wait);
  }
}

defineCard(DoshyTicker);
