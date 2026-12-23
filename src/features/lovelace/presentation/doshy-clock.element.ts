import { CLOCK_SPEC } from '@/features/lovelace/domain/doshy-clock.spec';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { numberOf } from '@/features/lovelace/domain/lovelace-entity.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import {
  clockDigits,
  clockParts,
  firstName,
  formatDate,
  greeting,
  handAngles,
  isValidZone,
  shortTime,
  sunEvents,
  sunTimes,
  unwrapAngle,
  weatherIcon,
  wants12h,
  DEFAULT_DATE_PATTERN,
  type ClockParts,
} from '@/features/lovelace/domain/lovelace-misc-clock.utils';
import { fitFontSize } from '@/features/lovelace/domain/lovelace-misc-fit.utils';
import { styleToSvg } from '@/features/lovelace/domain/lovelace-style.utils';
import { defineCard } from '@/features/lovelace/presentation/card-define.runtime';
import {
  DoshyBase,
  type CardConfig,
  type View,
} from '@/features/lovelace/presentation/doshy-base.element';
import {
  shrinkToFit,
  shrinkToWidth,
} from '@/features/lovelace/presentation/lovelace-misc-fit.runtime';
import { AlignedTick } from '@/features/lovelace/presentation/lovelace-misc-tick.runtime';
import { CLOCK_CSS } from '@/features/lovelace/presentation/lovelace-misc-clock-styles.constants';

type Zone = { label?: string; time_zone: string };
type ClockConfig = CardConfig & {
  variant?: 'digital' | 'analog' | 'flip';
  time_zone?: string;
  format?: 'auto' | '12h' | '24h';
  show_seconds?: boolean;
  numerals?: boolean;
  show_date?: boolean;
  date_format?: string;
  show_greeting?: boolean;
  user_name?: string;
  greeting_morning?: string;
  greeting_afternoon?: string;
  greeting_evening?: string;
  greeting_night?: string;
  show_sun?: boolean;
  sun_entity?: string;
  weather?: string;
  zones?: Zone[];
};

const SECOND = 1000;
const MINUTE = 60_000;
const FACE = 200;
const C = FACE / 2;
const SIDE_PAD = 16;
const WIDE_PX = 520;
const NO_LIMIT = 1000;
const MIN_SHRINK = 0.3;
const NUMERAL_R = 74;
const NUMERAL_PX = 15;
const MIN_NUMERAL_PX = 11;
const TICK_OUTER = 94;

class DoshyClock extends DoshyBase<ClockConfig> {
  static override spec = CLOCK_SPEC;

  private readonly tick = new AlignedTick();
  private angles = { hour: 0, minute: 0, second: 0 };
  /** 1, or less when a card with a fixed height clips its content: the clock then draws smaller (set after a paint measured the overflow) */
  private shrink = 1;
  private sizedAt = 0;

  protected override extraCss(): string {
    return CLOCK_CSS;
  }

  protected override entityIds(): string[] {
    const c = this.cfg;
    return [
      ...super.entityIds(),
      ...(c.show_sun ? [c.sun_entity ?? 'sun.sun'] : []),
      ...(c.weather ? [c.weather] : []),
    ].filter((x): x is string => typeof x === 'string');
  }

  protected override onConfig(cfg: ClockConfig): void {
    if (cfg.time_zone && !isValidZone(cfg.time_zone))
      throw new Error(
        `"time_zone" must be an IANA name such as Europe/Bucharest (got "${cfg.time_zone}").`,
      );
    for (const z of cfg.zones ?? [])
      if (!isValidZone(z.time_zone))
        throw new Error(
          `"zones": "${z.time_zone}" is not a known time zone name (use names like Asia/Tokyo).`,
        );
    this.angles = { hour: 0, minute: 0, second: 0 };
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.tick.stop();
  }

  private name(): string {
    const c = this.cfg;
    if (c.user_name === '-') return '';
    return c.user_name?.trim() || firstName(this.hassObj?.user?.name);
  }

  private greeting(ctx: CardContext, parts: ClockParts): string {
    const c = this.cfg;
    if (c.show_greeting === false || !ctx.visible('greeting')) return '';
    const base = ctx.style('greeting').text;
    const words = {
      morning: c.greeting_morning,
      afternoon: c.greeting_afternoon,
      evening: c.greeting_evening,
      night: c.greeting_night,
    };
    const text = base ? esc(ctx.render(base)) : esc(greeting(parts.hour, '', words));
    const name = this.name();
    return `<div ${ctx.at('greeting', 'c-greeting')}>${text}${name && !base ? `, <b>${esc(name)}</b>` : ''}</div>`;
  }

  private digital(ctx: CardContext, parts: ClockParts, hour12: boolean, fit: number): string {
    const d = clockDigits(parts, hour12);
    const size = ctx.style('time').font_size ?? fit;
    const sec =
      this.cfg.show_seconds && ctx.visible('seconds')
        ? `<span ${ctx.at('seconds', 'c-sec')}>:${d.s}</span>`
        : '';
    const ampm =
      d.suffix && ctx.visible('ampm') ? `<span ${ctx.at('ampm', 'c-ampm')}>${d.suffix}</span>` : '';
    return `<div data-fit ${ctx.at('time', 'c-time', undefined, `font-size:${size}px`)} role="timer" aria-label="${esc(`${d.h}:${d.m} ${d.suffix}`.trim())}"><span>${d.h}:${d.m}</span>${sec}${ampm}</div>`;
  }

  private flip(ctx: CardContext, parts: ClockParts, hour12: boolean, fit: number): string {
    const d = clockDigits(parts, hour12);
    const size = ctx.style('flip').font_size ?? fit;
    const card = (key: string, ch: string) =>
      `<span data-key="${key}-${ch}" ${ctx.at('flip', 'c-flip')}>${ch}</span>`;
    const pair = (key: string, v: string) =>
      `<span class="c-pair">${[...v].map((ch, i) => card(`${key}${i}`, ch)).join('')}</span>`;
    const sec = this.cfg.show_seconds ? `<span class="c-flipsec">${pair('s', d.s)}</span>` : '';
    const ap =
      d.suffix && ctx.visible('ampm') ? `<span ${ctx.at('ampm', 'c-fap')}>${d.suffix}</span>` : '';
    return `<div data-fit class="c-flips" style="--c-size:${size}px" role="timer" aria-label="${esc(`${d.h}:${d.m} ${d.suffix}`.trim())}">${pair('h', d.h)}<span class="c-colon">:</span>${pair('m', d.m)}${sec}${ap}</div>`;
  }

  private analog(ctx: CardContext, parts: ClockParts, side: number): string {
    const target = handAngles(parts);
    const a = {
      hour: unwrapAngle(this.angles.hour, target.hour),
      minute: unwrapAngle(this.angles.minute, target.minute),
      second: unwrapAngle(this.angles.second, target.second),
    };
    this.angles = a;
    const sv = (el: string, base: { stroke?: string; fill?: string }) =>
      styleToSvg(ctx.style(el), base);
    const minor: string[] = [];
    const major: string[] = [];
    for (let i = 0; i < 60; i++) {
      const big = i % 5 === 0;
      const r0 = TICK_OUTER - (big ? 9 : 4);
      const cos = Math.cos((i * Math.PI) / 30);
      const sin = Math.sin((i * Math.PI) / 30);
      (big ? major : minor).push(
        `M${(C + sin * r0).toFixed(1)} ${(C - cos * r0).toFixed(1)}L${(C + sin * TICK_OUTER).toFixed(1)} ${(C - cos * TICK_OUTER).toFixed(1)}`,
      );
    }
    const ticks = ctx.visible('ticks')
      ? `<path d="${minor.join('')}" stroke="var(--dc-c)" stroke-width="1" stroke-opacity=".35" fill="none" style="${sv('ticks', { stroke: 'var(--dc-text)' })}"/><path d="${major.join('')}" stroke="var(--dc-c)" stroke-width="2.4" stroke-linecap="round" fill="none" style="${sv('ticks', { stroke: 'var(--dc-text)' })}"/>`
      : '';
    const numeralSize = Math.max(NUMERAL_PX, Math.round((FACE / side) * MIN_NUMERAL_PX * 10) / 10);
    const numerals =
      this.cfg.numerals !== false && ctx.visible('numerals')
        ? Array.from(
            { length: 12 },
            (_, i) =>
              `<text x="${(C + Math.sin(((i + 1) * Math.PI) / 6) * NUMERAL_R).toFixed(1)}" y="${(C - Math.cos(((i + 1) * Math.PI) / 6) * NUMERAL_R).toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-size="${numeralSize}" font-weight="600" fill="var(--dc-c)" style="${sv('numerals', { stroke: 'var(--dc-text)' })}">${i + 1}</text>`,
          ).join('')
        : '';
    const hand = (id: string, cls: string, deg: number, len: number, width: number, tail = 0) =>
      `<g class="c-hand ${cls}" style="transform:rotate(${deg.toFixed(2)}deg)"><line x1="${C}" y1="${C + tail}" x2="${C}" y2="${C - len}" stroke="var(--dc-c)" stroke-width="${width}" stroke-linecap="round" style="${sv(id, { stroke: 'var(--dc-text)' })}"/></g>`;
    const second =
      this.cfg.show_seconds && ctx.visible('second_hand')
        ? hand('second_hand', 'sec', a.second, 84, 1.6, 16)
        : '';
    return `<svg data-fit class="c-face" viewBox="0 0 ${FACE} ${FACE}" style="--c-side:${side}px" role="img" aria-label="Analog clock"><circle cx="${C}" cy="${C}" r="98" fill="var(--dc-c)" fill-opacity=".05" stroke="var(--dc-c)" stroke-opacity=".25" stroke-width="2" style="${sv('face', { stroke: 'var(--dc-text)' })}"/>${ticks}${numerals}${hand('hour_hand', 'hr', a.hour, 50, 5)}${hand('minute_hand', 'min', a.minute, 68, 3.4)}${second}<circle cx="${C}" cy="${C}" r="5" fill="var(--dc-c)" style="${sv('hub', { stroke: 'var(--dc-accent)' })}"/></svg>`;
  }

  private chips(ctx: CardContext, now: number, tz: string | undefined, hour12: boolean): string {
    const c = this.cfg;
    if (!ctx.visible('chip')) return '';
    const out: string[] = [];
    if (c.show_sun) {
      const sun = ctx.st(c.sun_entity ?? 'sun.sun');
      sunEvents(sunTimes(sun?.attributes), now).forEach((e, i) => {
        const icon = e.kind === 'rising' ? 'mdi:weather-sunset-up' : 'mdi:weather-sunset-down';
        out.push(
          `<span ${ctx.at('chip', `dc-chip c-chip${i === 0 ? ' next' : ''}`)} data-tip="${e.kind === 'rising' ? 'Sunrise' : 'Sunset'}"><span class="dc-icon"><ha-icon icon="${icon}"></ha-icon></span>${esc(shortTime(e.at, tz, hour12))}</span>`,
        );
      });
    }
    const w = c.weather ? ctx.st(c.weather) : undefined;
    if (w) {
      const t = numberOf(w, 'temperature');
      const unit = String(w.attributes.temperature_unit ?? '');
      out.push(
        `<span ${ctx.at('chip', 'dc-chip c-chip', c.weather)}><span class="dc-icon"><ha-icon icon="${weatherIcon(w.state)}"></ha-icon></span>${t === null ? '' : `${Math.round(t)}${esc(unit)}`} ${esc(ctx.stateText(c.weather))}</span>`,
      );
    }
    return out.length ? `<div class="c-chips">${out.join('')}</div>` : '';
  }

  private zones(ctx: CardContext, now: number, hour12: boolean): string {
    const zones = this.cfg.zones ?? [];
    if (!zones.length || !ctx.visible('zone')) return '';
    return `<div class="c-zones">${zones.map((z) => `<div ${ctx.at('zone', 'c-zone')}><b>${esc(shortTime(now, z.time_zone, hour12))}</b><span>${esc(z.label || z.time_zone.split('/').pop()?.replaceAll('_', ' ') || '')}</span></div>`).join('')}</div>`;
  }

  protected override content(ctx: CardContext, view: View): string {
    const c = this.cfg;
    const now = Date.now();
    const tz = c.time_zone || undefined;
    const hour12 = wants12h(c.format, this.hassObj?.locale?.time_format);
    const parts = clockParts(now, tz);
    const locale = this.hassObj?.locale?.language ?? this.hassObj?.language;
    const variant = c.variant ?? 'digital';
    const w = view.width || 320;
    const wide = variant === 'analog' && w >= WIDE_PX;
    const textW = wide ? w * 0.5 : w - 2 * SIDE_PAD;
    if (Math.abs(w - this.sizedAt) > 1) {
      this.sizedAt = w;
      this.shrink = 1;
    }
    const sample = variant === 'flip' ? '00:00' : c.show_seconds ? '00:00:00' : '00:00';
    const fit =
      fitFontSize(sample, textW, NO_LIMIT, {
        min: 24,
        max: 130,
        ratio: variant === 'flip' ? (c.show_seconds ? 0.5 : 0.66) : 0.56,
        line: 1.05,
      }) * this.shrink;
    const side = Math.round(
      Math.max(80, Math.min(wide ? w * 0.4 : w - 2 * SIDE_PAD, 240) * this.shrink),
    );
    const face =
      variant === 'analog'
        ? this.analog(ctx, parts, side)
        : variant === 'flip'
          ? this.flip(ctx, parts, hour12, fit)
          : this.digital(ctx, parts, hour12, fit);
    const date =
      c.show_date !== false && ctx.visible('date')
        ? `<div ${ctx.at('date', 'c-date')}>${ctx.style('date').text ? ctx.text('date', '') : esc(formatDate(now, tz, locale, c.date_format || DEFAULT_DATE_PATTERN))}</div>`
        : '';
    const text = `<div class="c-text">${this.greeting(ctx, parts)}${variant === 'analog' ? '' : face}${date}${this.chips(ctx, now, tz, hour12)}${this.zones(ctx, now, hour12)}</div>`;
    const act = c.tap_action || c.hold_action ? ctx.act('card') : '';
    return `<div class="c-wrap${wide ? ' side' : ''}" ${act}>${variant === 'analog' ? `${face}` : ''}${text}</div>`;
  }

  protected override afterPaint(_ctx: CardContext, _view: View): void {
    this.tick.arm(this.cfg.show_seconds ? SECOND : MINUTE, () => this.requestPaint());
    const part = this.body.querySelector('[data-fit]');
    const room = this.body.querySelector('.c-wrap')?.clientWidth ?? 0;
    const next =
      (part ? shrinkToWidth(part, room, this.shrink, MIN_SHRINK) : null) ??
      shrinkToFit(this.body, this.shrink, MIN_SHRINK);
    if (next !== null) {
      this.shrink = next;
      this.requestPaint();
    }
  }
}

defineCard(DoshyClock);
