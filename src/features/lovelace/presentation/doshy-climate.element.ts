import { CLIMATE_SPEC } from '@/features/lovelace/domain/doshy-climate.spec';
import { dialFraction, dialFractionAt } from '@/features/lovelace/domain/look.adapter';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import type { HassEntity } from '@/features/lovelace/domain/lovelace-hass.model';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import {
  climateModel,
  humidifierModel,
  HUMIDITY_STEP,
  hvacTone,
  setpointReported,
  withLimits,
  type ClimateModel,
} from '@/features/lovelace/domain/lovelace-home-climate.utils';
import {
  bumpValue,
  DIAL_THROTTLE_MS,
  holdRepeatDelay,
  moveHandle,
  nearestHandle,
  snapToStep,
  valueAtFraction,
  type DialHandle,
  type DialValues,
} from '@/features/lovelace/domain/lovelace-home-dial.utils';
import { ThrottleBank } from '@/features/lovelace/domain/lovelace-home-throttle.utils';
import { haptic } from '@/features/lovelace/presentation/actions.runtime';
import { defineCard } from '@/features/lovelace/presentation/card-define.runtime';
import {
  DoshyBase,
  type CardConfig,
  type DragHandler,
} from '@/features/lovelace/presentation/doshy-base.element';
import { CLIMATE_CSS } from '@/features/lovelace/presentation/lovelace-home-climate.constants';
import { extrasMarkup } from '@/features/lovelace/presentation/lovelace-home-climate.runtime';
import { DIAL_RING_INNER } from '@/features/lovelace/presentation/lovelace-home-dial.constants';
import { dialMarkup, paintDial } from '@/features/lovelace/presentation/lovelace-home-dial.runtime';

type ClimateConfig = CardConfig & {
  humidifier?: string;
  dial_size?: number;
  min_temp?: number;
  max_temp?: number;
  step?: number;
  show_current?: boolean;
  show_steps?: boolean;
  show_modes?: boolean;
  show_presets?: boolean;
  show_fan?: boolean;
  show_humidity?: boolean;
  aura?: boolean;
};
type Pending = { target?: number; low?: number; high?: number; until: number };
type Dispatch = { domain: string; service: string; data: Record<string, unknown>; entity: string };

/** How long a value the person just set stays on show before the reported one is trusted again. */
const SETTLE_MS = 4000;

class DoshyClimate extends DoshyBase<ClimateConfig> {
  static override spec = CLIMATE_SPEC;

  private setpoint: Pending | null = null;
  private pendingHum: { value: number; until: number } | null = null;
  private sel: 'low' | 'high' = 'low';
  private repeat?: number;
  private readonly bank = new ThrottleBank<Dispatch>(
    (_key, d) => this.call(d.domain, d.service, d.data, { entity_id: d.entity }),
    DIAL_THROTTLE_MS,
    (a, b) => JSON.stringify(a) === JSON.stringify(b),
  );

  constructor() {
    super();
    this.shell.addEventListener('click', (e) => this.onClick(e));
    this.shell.addEventListener('pointerdown', (e) => this.holdStep(e as PointerEvent));
    this.shell.addEventListener('keydown', (e) => this.onKey(e as KeyboardEvent));
  }

  protected override extraCss(): string {
    return CLIMATE_CSS;
  }

  protected override entityIds(): string[] {
    return [...super.entityIds(), ...(this.cfg.humidifier ? [this.cfg.humidifier] : [])];
  }

  override disconnectedCallback(): void {
    window.clearTimeout(this.repeat);
    this.bank.flushAll();
    super.disconnectedCallback();
  }

  // ---- model and values --------------------------------------------------------------------------------------------------------------

  private model(st: HassEntity | undefined): ClimateModel {
    return withLimits(
      climateModel(st, this.hass?.config?.unit_system?.temperature ?? '°C'),
      this.cfg,
    );
  }

  private current(): ClimateModel | null {
    const id = this.cfg.entity;
    return id && this.hass?.states[id] ? this.model(this.hass.states[id]) : null;
  }

  /** What the dial shows: the value just set, until the thermostat reports it (or the time is up), else the reported one. */
  private values(m: ClimateModel): DialValues {
    const p = this.setpoint;
    if (p && (Date.now() > p.until || setpointReported(m, p))) this.setpoint = null;
    const live = this.setpoint;
    return {
      min: m.min,
      max: m.max,
      target: live?.target ?? m.target,
      low: live?.low ?? m.low,
      high: live?.high ?? m.high,
      current: m.current,
    };
  }

  private setPending(next: Omit<Pending, 'until'>): void {
    this.setpoint = { ...this.setpoint, ...next, until: Date.now() + SETTLE_MS };
    window.setTimeout(() => this.requestPaint(), SETTLE_MS + 50);
    this.requestPaint();
  }

  // ---- changing the setpoint ---------------------------------------------------------------------------------------------------------

  /** Move a handle to a value: snapped, throttled to Home Assistant, shown at once. Returns the values to draw. */
  private adjust(m: ClimateModel, which: DialHandle, value: number): DialValues {
    const entity = this.cfg.entity ?? '';
    const cur = this.values(m);
    if (m.dual && cur.low !== null && cur.high !== null && which !== 'target') {
      const mv = moveHandle(which, value, cur.low, cur.high, m.step, m.min, m.max);
      this.setPending(mv);
      this.bank.push(`${entity}|temp`, {
        domain: 'climate',
        service: 'set_temperature',
        data: { target_temp_low: mv.low, target_temp_high: mv.high },
        entity,
      });
      return { ...cur, low: mv.low, high: mv.high };
    }
    const target = snapToStep(value, m.step, m.min, m.max);
    this.setPending({ target });
    this.bank.push(`${entity}|temp`, {
      domain: 'climate',
      service: 'set_temperature',
      data: { temperature: target },
      entity,
    });
    return { ...cur, target };
  }

  private step(dir: 1 | -1): void {
    const m = this.current();
    if (!m?.adjustable) return;
    const v = this.values(m);
    const which: DialHandle = m.dual ? this.sel : 'target';
    const base =
      (which === 'low' ? v.low : which === 'high' ? v.high : v.target) ?? m.current ?? m.min;
    this.adjust(m, which, bumpValue(base, dir, m.step, m.min, m.max));
  }

  private stepHumidity(dir: 1 | -1): void {
    const id = this.cfg.humidifier;
    const h = id ? humidifierModel(this.hass?.states[id]) : undefined;
    if (!id || !h) return;
    const base =
      (this.pendingHum && Date.now() < this.pendingHum.until ? this.pendingHum.value : h.target) ??
      h.current ??
      50;
    const value = Math.min(
      h.max,
      Math.max(h.min, Math.round(base / HUMIDITY_STEP) * HUMIDITY_STEP + dir * HUMIDITY_STEP),
    );
    this.pendingHum = { value, until: Date.now() + SETTLE_MS };
    window.setTimeout(() => this.requestPaint(), SETTLE_MS + 50);
    this.bank.push(`${id}|hum`, {
      domain: 'humidifier',
      service: 'set_humidity',
      data: { humidity: value },
      entity: id,
    });
    this.requestPaint();
  }

  // ---- gestures ----------------------------------------------------------------------------------------------------------------------

  protected override dragHandler(id: string, el: HTMLElement, e: PointerEvent): DragHandler | null {
    const m = this.current();
    if (id !== 'dial' || !m?.adjustable) return null;
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    // a finger on the numbers is a page scroll (the face is touch-action pan-y), never a setpoint change
    if (
      e.pointerType === 'touch' &&
      Math.hypot(e.clientX - cx, e.clientY - cy) < (r.width / 2) * DIAL_RING_INNER
    )
      return null;
    const at = (ev: PointerEvent): number => dialFractionAt(cx, cy, ev.clientX, ev.clientY);
    const v = this.values(m);
    let which: DialHandle = 'target';
    if (m.dual && v.low !== null && v.high !== null) {
      which = nearestHandle(
        at(e),
        dialFraction(v.low, m.min, m.max),
        dialFraction(v.high, m.min, m.max),
      );
      this.sel = which;
    }
    const entity = this.cfg.entity ?? '';
    return {
      start: () => el.classList.add('dragging'),
      move: (_dx, _dy, ev) =>
        paintDial(el, this.adjust(m, which, valueAtFraction(at(ev), m.min, m.max, m.step)), m.step),
      end: () => {
        this.bank.flush(`${entity}|temp`);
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
    this.step(dir);
    let n = 0;
    const tick = (): void => {
      this.step(dir);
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
    this.step(dir);
  }

  private onClick(e: MouseEvent): void {
    const t = (e.target as Element | null)?.closest<HTMLElement>(
      '[data-mode],[data-preset],[data-fan],[data-sel],[data-step],[data-hstep],[data-hpower]',
    );
    const entity = this.cfg.entity;
    if (!t || !entity) return;
    const target = { entity_id: entity };
    const d = t.dataset;
    if (d.mode) this.call('climate', 'set_hvac_mode', { hvac_mode: d.mode }, target);
    else if (d.preset) this.call('climate', 'set_preset_mode', { preset_mode: d.preset }, target);
    else if (d.fan) this.call('climate', 'set_fan_mode', { fan_mode: d.fan }, target);
    else if (d.sel) {
      this.sel = d.sel === 'high' ? 'high' : 'low';
      this.requestPaint();
    } else if (d.step && e.detail === 0) this.step(Number(d.step) as 1 | -1);
    else if (d.hstep) this.stepHumidity(Number(d.hstep) as 1 | -1);
    else if (d.hpower && this.cfg.humidifier)
      this.call(
        'humidifier',
        this.hass?.states[this.cfg.humidifier]?.state === 'on' ? 'turn_off' : 'turn_on',
        {},
        { entity_id: this.cfg.humidifier },
      );
    if (d.mode || d.preset || d.fan || d.hpower) haptic();
  }

  // ---- drawing -----------------------------------------------------------------------------------------------------------------------

  protected override content(ctx: CardContext): string {
    const c = this.cfg;
    const st = ctx.st();
    if (!st)
      return `<div class="dc-empty">${esc(c.entity ?? 'The thermostat')} was not found in Home Assistant.</div>`;
    const m = this.model(st);
    const values = this.values(m);
    const hs = c.humidifier ? ctx.st(c.humidifier) : undefined;
    const h = hs ? humidifierModel(hs) : undefined;
    if (this.pendingHum && Date.now() > this.pendingHum.until) this.pendingHum = null;
    const title = ctx.visible('title') ? ctx.text('title', ctx.name()) : '';
    const icon = c.icon ? ctx.icon('title') : '';
    const head =
      title || icon
        ? `<div class="dc-head">${icon}<div ${ctx.at('title', 'dc-title')}>${title}</div></div>`
        : '';
    const view = {
      model: m,
      values,
      tone: hvacTone(m),
      sel: this.sel,
      show: { current: c.show_current !== false, steps: c.show_steps !== false },
    };
    const size = Math.max(160, Math.min(360, typeof c.dial_size === 'number' ? c.dial_size : 260));
    const extras = extrasMarkup(
      ctx,
      m,
      {
        modes: c.show_modes !== false,
        presets: c.show_presets !== false,
        fan: c.show_fan !== false,
        humidity: c.show_humidity !== false,
      },
      h,
      this.pendingHum?.value ?? h?.target ?? null,
    );
    return `<div class="climate" style="--dial-max:${size}px">${head}<div class="cl-grid">${dialMarkup(ctx, view, c.aura !== false)}<div class="cx">${extras}</div></div></div>`;
  }
}

defineCard(DoshyClimate);
