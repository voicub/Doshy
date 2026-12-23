import { HUMIDIFIER_SPEC } from '@/features/lovelace/domain/doshy-humidifier.spec';
import { dialFractionAt } from '@/features/lovelace/domain/look.adapter';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { domainOf } from '@/features/lovelace/domain/lovelace-entity.utils';
import type { SeriesPoint } from '@/features/lovelace/domain/lovelace-hass.model';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import {
  bumpValue,
  DIAL_THROTTLE_MS,
  holdRepeatDelay,
  snapToStep,
  valueAtFraction,
} from '@/features/lovelace/domain/lovelace-home-dial.utils';
import { ThrottleBank } from '@/features/lovelace/domain/lovelace-home-throttle.utils';
import {
  appendTrail,
  COMFORT_PROBLEM,
  comfortOf,
  companionsOf,
  COMPANION_KEYS,
  humidifierModel,
  humidifierTone,
  parseComfort,
  sensorReading,
  type CompanionKey,
  type HumidifierModel,
  type TrailPoint,
} from '@/features/lovelace/domain/lovelace-humidifier.utils';
import { haptic } from '@/features/lovelace/presentation/actions.runtime';
import { defineCard } from '@/features/lovelace/presentation/card-define.runtime';
import {
  DoshyBase,
  type CardConfig,
  type DragHandler,
  type View,
} from '@/features/lovelace/presentation/doshy-base.element';
import { SeriesLoader } from '@/features/lovelace/presentation/gauge-history.runtime';
import { SPARK_CSS } from '@/features/lovelace/presentation/gauge-spark.runtime';
import {
  humidityDialMarkup,
  paintHumidity,
} from '@/features/lovelace/presentation/humidifier-dial.runtime';
import { HUMIDIFIER_CSS } from '@/features/lovelace/presentation/humidifier-styles.constants';
import { trendMarkup } from '@/features/lovelace/presentation/humidifier-trend.utils';
import {
  compactMarkup,
  headMarkup,
  ringExtras,
  statMarkup,
  tilesMarkup,
  type HumView,
} from '@/features/lovelace/presentation/humidifier-views.utils';
import { DIAL_RING_INNER } from '@/features/lovelace/presentation/lovelace-home-dial.constants';

type Variant = 'ring' | 'compact' | 'stat' | 'tiles';
type Config = CardConfig &
  Partial<Record<CompanionKey, string>> & {
    variant?: Variant;
    step?: number;
    min?: number;
    max?: number;
    dial_size?: number;
    comfort?: unknown;
    show_comfort?: boolean;
    show_current?: boolean;
    show_steps?: boolean;
    show_power?: boolean;
    show_modes?: boolean;
    show_chips?: boolean;
    aura?: boolean;
  };

/** How long a target the person just set stays on show before the reported one is trusted again. */
const SETTLE_MS = 4000;
const TREND_REFRESH_MS = 5 * 60_000;
let counter = 0;

/** doshy-humidifier: a dehumidifier or humidifier as a ring you drag to the target humidity, with the room reading, power, modes and companion chips; compact, stat and tiles too. */
class DoshyHumidifier extends DoshyBase<Config> {
  static override spec = HUMIDIFIER_SPEC;

  private setting: { value: number; until: number } | null = null;
  private repeat?: number;
  private trail: TrailPoint[] = [];
  private readonly uid = `hm${++counter}`;
  private readonly loader = new SeriesLoader(() => this.requestPaint());
  private readonly bank = new ThrottleBank<number>(
    (entity, humidity) =>
      this.call('humidifier', 'set_humidity', { humidity }, { entity_id: entity }),
    DIAL_THROTTLE_MS,
  );

  constructor() {
    super();
    this.shell.addEventListener('click', (e) => this.onClick(e));
    this.shell.addEventListener('pointerdown', (e) => this.holdStep(e as PointerEvent));
    this.shell.addEventListener('keydown', (e) => this.onKey(e as KeyboardEvent));
  }

  protected override extraCss(): string {
    return HUMIDIFIER_CSS + SPARK_CSS;
  }

  override setConfig(config: unknown): void {
    const comfort = (config as { comfort?: unknown } | null)?.comfort;
    if (parseComfort(comfort) === null) throw new Error(COMFORT_PROBLEM);
    super.setConfig(config);
  }

  protected override entityIds(): string[] {
    const own = COMPANION_KEYS.map((k) => this.cfg[k]).filter(
      (id): id is string => typeof id === 'string' && !!id,
    );
    return [...super.entityIds(), ...own];
  }

  /** Sections view: the ring wants half a row or more, the compact variant a whole row of one line. */
  override getGridOptions(): Record<string, number | 'auto'> {
    const base = super.getGridOptions();
    // the page asks for the grid options of a card that has no config yet (the picker, the fake page)
    const variant = (this.cfg as Config | undefined)?.variant ?? 'ring';
    if (variant === 'ring') return base;
    const flat = Object.fromEntries(Object.entries(base).filter(([k]) => k !== 'min_rows'));
    return variant === 'compact'
      ? { ...flat, columns: 12, min_columns: 4 }
      : { ...flat, min_columns: 3 };
  }

  override disconnectedCallback(): void {
    window.clearTimeout(this.repeat);
    this.bank.flushAll();
    super.disconnectedCallback();
  }

  // ---- model and values --------------------------------------------------------------------------------------------------------------

  private reading(): HumidifierModel {
    const c = this.cfg;
    const st = c.entity ? this.hass?.states[c.entity] : undefined;
    const sensor =
      typeof c.humidity_sensor === 'string' ? this.hass?.states[c.humidity_sensor] : undefined;
    return humidifierModel(c.entity, st, c, sensorReading(sensor));
  }

  /** The target on show: the value just set, until the device reports it (or the time is up), else the reported one. */
  private shownTarget(m: HumidifierModel): number | null {
    const p = this.setting;
    if (
      p &&
      (Date.now() > p.until || (m.target !== null && Math.abs(m.target - p.value) < m.step / 2))
    )
      this.setting = null;
    return this.setting?.value ?? m.target;
  }

  // ---- changing the target -----------------------------------------------------------------------------------------------------------

  /** Move the target to a value: snapped, throttled to Home Assistant, shown at once. Returns the value drawn. */
  private adjust(m: HumidifierModel, value: number): number {
    const target = snapToStep(value, m.step, m.min, m.max);
    this.setting = { value: target, until: Date.now() + SETTLE_MS };
    window.setTimeout(() => this.requestPaint(), SETTLE_MS + 50);
    this.bank.push(this.cfg.entity ?? '', target);
    return target;
  }

  private stepBy(dir: 1 | -1): void {
    const m = this.reading();
    if (!m.adjustable) return;
    const base = this.shownTarget(m) ?? m.current ?? m.min;
    this.adjust(m, bumpValue(base, dir, m.step, m.min, m.max));
    this.requestPaint();
  }

  // ---- gestures ----------------------------------------------------------------------------------------------------------------------

  protected override dragHandler(id: string, el: HTMLElement, e: PointerEvent): DragHandler | null {
    const m = this.reading();
    if (id !== 'dial' || !m.adjustable) return null;
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    // a finger on the numbers is a page scroll (the face is touch-action pan-y), never a target change
    if (
      e.pointerType === 'touch' &&
      Math.hypot(e.clientX - cx, e.clientY - cy) < (r.width / 2) * DIAL_RING_INNER
    )
      return null;
    const at = (ev: PointerEvent): number => dialFractionAt(cx, cy, ev.clientX, ev.clientY);
    const entity = this.cfg.entity ?? '';
    return {
      start: () => el.classList.add('dragging'),
      move: (_dx, _dy, ev) => {
        const target = this.adjust(m, valueAtFraction(at(ev), m.min, m.max, m.step));
        paintHumidity(el, {
          min: m.min,
          max: m.max,
          target,
          low: null,
          high: null,
          current: m.current,
        });
      },
      end: () => {
        this.bank.flush(entity);
        el.classList.remove('dragging');
      },
    };
  }

  /** Plus and minus act at once on press and repeat while held (slow, then faster). */
  private holdStep(e: PointerEvent): void {
    const dir = Number(
      (e.target as Element | null)?.closest<HTMLElement>('[data-step]:not(:disabled)')?.dataset
        .step,
    ) as 1 | -1;
    if (!dir) return;
    this.stepBy(dir);
    let n = 0;
    const tick = (): void => {
      this.stepBy(dir);
      this.repeat = window.setTimeout(tick, holdRepeatDelay(++n));
    };
    this.repeat = window.setTimeout(tick, holdRepeatDelay(0));
    const stop = (): void => {
      window.clearTimeout(this.repeat);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
    };
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  }

  private onKey(e: KeyboardEvent): void {
    if (!(e.target as Element | null)?.closest('[data-act="dial"]')) return;
    const dir =
      e.key === 'ArrowUp' || e.key === 'ArrowRight'
        ? 1
        : e.key === 'ArrowDown' || e.key === 'ArrowLeft'
          ? -1
          : 0;
    if (!dir) return;
    e.preventDefault();
    this.stepBy(dir);
  }

  private onClick(e: MouseEvent): void {
    const t = (e.target as Element | null)?.closest<HTMLElement>('[data-hact],[data-step]');
    const entity = this.cfg.entity;
    if (!t || !entity) return;
    const d = t.dataset;
    if (d.step) {
      // a pointer press already stepped (holdStep); a click with no pointer (the keyboard) steps here
      if (e.detail === 0) this.stepBy(Number(d.step) as 1 | -1);
      return;
    }
    if (d.hact === 'power') this.switchOf(entity);
    else if (d.hact === 'plug' && d.entity) this.switchOf(d.entity);
    else if (d.hact === 'mode' && d.mode)
      this.call('humidifier', 'set_mode', { mode: d.mode }, { entity_id: entity });
    haptic();
  }

  /** Switch an entity on when it is off and off when it is on, with its own domain's services. */
  private switchOf(entity: string): void {
    const on = this.hass?.states[entity]?.state === 'on';
    this.call(domainOf(entity), on ? 'turn_off' : 'turn_on', {}, { entity_id: entity });
  }

  // ---- drawing -----------------------------------------------------------------------------------------------------------------------

  /** The trend of the stat variant: the day of the humidity sensor when there is one, else what this card has seen of the reading. */
  private trendOf(ctx: CardContext, view: View, m: HumidifierModel): string {
    const sensor = typeof this.cfg.humidity_sensor === 'string' ? this.cfg.humidity_sensor : '';
    const now = Date.now();
    if (m.current !== null) this.trail = appendTrail(this.trail, now, m.current);
    if (sensor)
      this.loader.ensure(
        this.hass,
        { ids: [sensor], period: 'day', source: 'history' },
        TREND_REFRESH_MS,
      );
    const past: SeriesPoint[] =
      sensor && this.loader.points(sensor).length ? this.loader.points(sensor) : [];
    const pts = past.length
      ? [...past, ...(m.current === null ? [] : [{ t: now, v: m.current }])]
      : this.trail;
    return trendMarkup(ctx, this.uid, pts, view.width);
  }

  protected override content(ctx: CardContext, view: View): string {
    const c = this.cfg;
    if (!ctx.st())
      return `<div class="dc-empty">${esc(c.entity ?? 'The humidifier')} was not found in Home Assistant.</div>`;
    const m = this.reading();
    const band = c.show_comfort === false ? null : parseComfort(c.comfort);
    // a switch has no dial: the ring variant becomes the stat one
    const variant: Variant =
      m.kind === 'switch' && (c.variant ?? 'ring') === 'ring' ? 'stat' : (c.variant ?? 'ring');
    const v: HumView = {
      model: m,
      tone: humidifierTone(m),
      target: this.shownTarget(m),
      band,
      comfort: band ? comfortOf(m.current, band) : null,
      showCurrent: c.show_current !== false,
      showSteps: c.show_steps !== false,
      companions: companionsOf(
        c,
        (id) => ctx.st(id),
        (id) => ctx.stateText(id),
      ),
      show: {
        power: c.show_power !== false,
        modes: c.show_modes !== false,
        chips: c.show_chips !== false,
      },
      trend: variant === 'stat' ? this.trendOf(ctx, view, m) : '',
      cardAct: c.tap_action || c.hold_action || c.double_tap_action ? ctx.act('card') : '',
    };
    if (variant === 'compact') return compactMarkup(ctx, v);
    if (variant === 'stat') return statMarkup(ctx, v);
    if (variant === 'tiles') return `${headMarkup(ctx, v)}${tilesMarkup(ctx, v)}`;
    const size = Math.max(160, Math.min(360, typeof c.dial_size === 'number' ? c.dial_size : 260));
    return `<div class="hm" style="--dial-max:${size}px">${headMarkup(ctx, v)}<div class="hm-grid">${humidityDialMarkup(ctx, v, c.aura !== false)}<div class="hm-x">${ringExtras(ctx, v)}</div></div></div>`;
  }
}

defineCard(DoshyHumidifier);
