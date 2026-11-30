import { POWER_NOW_SPEC } from '@/features/lovelace/domain/doshy-power-now.spec';
import { powerParts } from '@/features/lovelace/domain/lovelace-energy-flow-format.utils';
import { entityWatts } from '@/features/lovelace/domain/lovelace-energy-flow-power.utils';
import { resolvePrice } from '@/features/lovelace/domain/lovelace-energy-prefs.utils';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { toWatts } from '@/features/lovelace/domain/lovelace-format.utils';
import type { SeriesPoint } from '@/features/lovelace/domain/lovelace-hass.model';
import { unitOf } from '@/features/lovelace/domain/lovelace-entity.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import {
  appendPoint,
  costPerHour,
  costText,
  gaugeFraction,
  gaugeMax,
  levelColor,
  maxSince,
  mergeSeed,
  parsePowerNowConfig,
  startOfDay,
  windowed,
  type PowerNowConfig,
} from '@/features/lovelace/domain/lovelace-power-now.utils';
import {
  historyRows,
  numericPoints,
  statPoints,
} from '@/features/lovelace/domain/lovelace-series.utils';
import { colorValue } from '@/features/lovelace/domain/lovelace-style.utils';
import { defineCard } from '@/features/lovelace/presentation/card-define.runtime';
import {
  DoshyBase,
  type CardConfig,
  type View,
} from '@/features/lovelace/presentation/doshy-base.element';
import { fetchHistory, fetchStatistics } from '@/features/lovelace/presentation/history.runtime';
import { POWER_NOW_CSS } from '@/features/lovelace/presentation/power-now-styles.constants';
import {
  ringSvg,
  sparkHtml,
  wattText,
} from '@/features/lovelace/presentation/power-now-spark.utils';

const GAP_PX = 12;
const SLIDE_MS = 30_000;
const SOLAR = '#ffb020';
const GRID_IMPORT = '#4f9dff';
const GRID_EXPORT = '#a78bfa';
const BATTERY = '#34d399';

/** doshy-power-now: live power with a count-up number, level colour, a live sparkline (seeded from the history, then kept in memory), today's maximum and the cost per hour. */
class DoshyPowerNow extends DoshyBase<CardConfig> {
  static override spec = POWER_NOW_SPEC;

  private pn!: PowerNowConfig;
  private seed: SeriesPoint[] = [];
  private live: SeriesPoint[] = [];
  private lastStamp = '';
  private seededFor = '';
  private statMax: number | null = null;
  private timer = false;

  protected override extraCss(): string {
    return POWER_NOW_CSS;
  }

  protected override onConfig(cfg: CardConfig): void {
    const next = parsePowerNowConfig(cfg);
    if (!this.pn || next.minutes !== this.pn.minutes || cfg.entity !== this.cfg?.entity) {
      this.seed = [];
      this.live = [];
      this.lastStamp = '';
      this.seededFor = '';
      this.statMax = null;
    }
    this.pn = next;
  }

  protected override entityIds(): string[] {
    const p = parsePowerNowConfig(this.cfg);
    return [
      ...super.entityIds(),
      p.priceEntity,
      p.flows.solar,
      p.flows.grid,
      p.flows.battery,
    ].filter((x): x is string => !!x);
  }

  protected override content(ctx: CardContext, view: View): string {
    const c = this.pn;
    const id = this.cfg.entity;
    const st = ctx.st();
    const raw = entityWatts(st);
    if (!id || raw === null)
      return `${this.head(ctx)}<div class="pn-empty">${esc(!id ? 'Choose a power sensor in the card editor.' : `${ctx.name()} has no power reading right now.`)}</div>`;
    const w = c.invert ? -raw : raw;
    const now = Date.now();
    this.track(`${st?.last_updated ?? st?.last_changed ?? ''}|${st?.state ?? ''}`, w, now);
    const locale = ctx.env.locale;
    const window = c.minutes * 60_000;
    const series = windowed(mergeSeed(this.seed, this.live), now, window);
    const dayFrom = startOfDay(now);
    const liveMax = maxSince([...this.seed, ...this.live], dayFrom);
    const dayMax = [this.statMax, liveMax?.v ?? null, w]
      .filter((v): v is number => v !== null)
      .reduce((a, b) => Math.max(a, b), 0);
    const color = levelColor(w, c.levels, c.smooth);
    const parts = powerParts(Math.abs(w), c.unit, c.decimals, locale);
    const dec =
      parts.num.includes('.') || parts.num.includes(',')
        ? (parts.num.split(/[.,]/)[1]?.length ?? 0)
        : 0;
    const valueNum = parts.unit === 'kW' ? Math.abs(w) / 1000 : Math.abs(w);
    const number = `<span ${ctx.at('value', 'pn-num')} data-key="pn-${parts.unit}" data-count="${valueNum}" data-dec="${dec}" data-keep>${esc(parts.num)}</span><span ${ctx.at('unit', 'pn-unit')}>${parts.unit}</span>`;
    const cost = this.cost(ctx, w, locale);
    const maxLine =
      c.showMax && ctx.visible('max_marker') && dayMax > 0
        ? `<div class="pn-max">Max today <b>${esc(wattText(dayMax, c, locale))}</b></div>`
        : '';
    const side =
      cost || (c.layout === 'number' && maxLine)
        ? `<div class="pn-side">${cost}${c.layout === 'number' ? maxLine : ''}</div>`
        : '';
    const sparkWidth = Math.max(120, (view.width || 360) - 2 * GAP_PX);
    const spark = sparkHtml(
      ctx,
      c,
      {
        points: series,
        now,
        windowMs: window,
        current: w,
        dayMax: dayMax > 0 ? dayMax : null,
        width: sparkWidth,
        locale,
      },
      color,
      (v) => wattText(v, c, locale),
    );
    const chips = this.chips(ctx, locale);
    const act = ctx.act('card');
    if (c.layout === 'ring') {
      const max = gaugeMax(c.gaugeMax, dayMax, Math.abs(w));
      const ring = ringSvg(
        ctx,
        gaugeFraction(w, max),
        c.showMax && dayMax > 0 ? gaugeFraction(dayMax, max) : null,
        color,
      );
      return `${this.head(ctx)}<div class="pn" style="--pn-c:${color}" ${act}><div class="pn-ring-wrap">${ring}<div class="pn-ring-center"><div class="pn-main">${number}</div>${maxLine}${cost}</div></div>${spark}${chips}</div>`;
    }
    return `${this.head(ctx)}<div class="pn" style="--pn-c:${color}" ${act}><div class="pn-top"><div class="pn-main">${number}</div>${side}</div>${spark}${chips}</div>`;
  }

  private head(ctx: CardContext): string {
    if (!this.cfg.name && !this.cfg.icon && !this.cfg.entity) return '';
    const id = this.cfg.entity;
    const icon = ctx.visible('icon') ? ctx.icon('icon', id, this.cfg.icon ?? 'mdi:flash') : '';
    const title = ctx.visible('title')
      ? `<div ${ctx.at('title', 'dc-title')}>${ctx.text('title', ctx.name())}</div>`
      : '<div class="dc-grow"></div>';
    return `<div class="dc-head" ${ctx.act('icon')}>${icon}${title}</div>`;
  }

  /** Adds the live reading to the in memory history when the entity reported something new. */
  private track(stamp: string, w: number, now: number): void {
    if (stamp === this.lastStamp) return;
    this.lastStamp = stamp;
    this.live = appendPoint(this.live, { t: now, v: w });
  }

  private cost(ctx: CardContext, w: number, locale?: string): string {
    const c = this.pn;
    if ((c.priceEntity === undefined && c.price === undefined) || !ctx.visible('cost')) return '';
    const price = resolvePrice(
      { entity: c.priceEntity, fixed: c.price },
      (pid) => ctx.st(pid)?.state,
    );
    const cost = costPerHour(w, price);
    if (cost === null) return '';
    const currency = c.currency ?? this.hass?.config?.currency ?? '';
    return `<div ${ctx.at('cost', 'pn-cost')}>${ctx.text('cost', costText(cost, currency, locale))}</div>`;
  }

  private chips(ctx: CardContext, locale?: string): string {
    const c = this.pn;
    const rows: { id: string; label: string; icon: string; color: string; w: number }[] = [];
    const read = (id: string | undefined, invert: boolean): number | null => {
      const v = id ? entityWatts(ctx.st(id)) : null;
      return v === null ? null : invert ? -v : v;
    };
    const solar = read(c.flows.solar, false);
    const grid = read(c.flows.grid, c.invertGrid);
    const battery = read(c.flows.battery, c.invertBattery);
    if (solar !== null && c.flows.solar)
      rows.push({
        id: c.flows.solar,
        label: 'Solar',
        icon: 'mdi:solar-power-variant',
        color: SOLAR,
        w: Math.max(0, solar),
      });
    if (grid !== null && c.flows.grid)
      rows.push({
        id: c.flows.grid,
        label: grid < 0 ? 'Exporting' : 'Grid',
        icon: 'mdi:transmission-tower',
        color: grid < 0 ? GRID_EXPORT : GRID_IMPORT,
        w: Math.abs(grid),
      });
    if (battery !== null && c.flows.battery)
      rows.push({
        id: c.flows.battery,
        label: battery < 0 ? 'Charging' : battery > 0 ? 'Battery' : 'Battery',
        icon: battery < 0 ? 'mdi:battery-charging' : 'mdi:battery',
        color: BATTERY,
        w: Math.abs(battery),
      });
    if (!rows.length) return '';
    const html = rows
      .filter((r) => ctx.visible('chip', r.id))
      .map((r) => {
        const p = powerParts(r.w, c.unit, c.decimals, locale);
        const col = ctx.style('chip', r.id).color
          ? colorValue(ctx.style('chip', r.id).color)
          : r.color;
        return `<span ${ctx.at('chip', 'pn-chip', r.id, `--c:${col}`)} ${ctx.act('chip', r.id)} data-key="chip-${esc(r.id)}"><span class="dc-icon"><ha-icon icon="${r.icon}"></ha-icon></span>${esc(r.label)} <b>${esc(p.num)}</b><small>${p.unit}</small></span>`;
      })
      .join('');
    return `<div class="pn-chips">${html}</div>`;
  }

  protected override afterPaint(ctx: CardContext): void {
    const hass = this.hass;
    const id = this.cfg.entity;
    if (!hass || !id) return;
    if (!this.timer) {
      this.timer = true;
      this.every(SLIDE_MS);
    }
    const key = `${id}|${this.pn.minutes}`;
    if (this.seededFor === key) return;
    this.seededFor = key;
    const unit = unitOf(ctx.st());
    const toW = (v: number): number => toWatts(v, unit || 'W') ?? v;
    const now = Date.now();
    const sign = this.pn.invert ? -1 : 1;
    void fetchHistory(hass, [id], now - this.pn.minutes * 60_000, now)
      .then((answer) => {
        this.seed = numericPoints(historyRows(answer, id)).map((p) => ({
          t: p.t,
          v: sign * toW(p.v),
        }));
        this.requestPaint();
      })
      .catch((e: unknown) => console.warn('doshy-power-now: history unavailable', e));
    if (this.pn.showMax)
      void fetchStatistics(hass, [id], startOfDay(now), now, 'hour', ['max'])
        .then((answer) => {
          const pts = statPoints(answer, id, 'max');
          this.statMax = pts.length ? Math.max(...pts.map((p) => toW(p.v))) : null;
          this.requestPaint();
        })
        .catch((e: unknown) => console.warn('doshy-power-now: statistics unavailable', e));
  }
}

defineCard(DoshyPowerNow);
