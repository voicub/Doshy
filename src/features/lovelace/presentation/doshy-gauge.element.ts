import { GAUGE_SPEC } from '@/features/lovelace/domain/doshy-gauge.spec';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { entityRefs } from '@/features/lovelace/domain/lovelace-entity.utils';
import { cx } from '@/features/lovelace/domain/lovelace-html.utils';
import {
  buildGaugeModel,
  parseRings,
  type GaugeConfig,
} from '@/features/lovelace/domain/lovelace-gauge-model.utils';
import { defineCard } from '@/features/lovelace/presentation/card-define.runtime';
import {
  DoshyBase,
  type CardConfig,
  type View,
} from '@/features/lovelace/presentation/doshy-base.element';
import { GAUGE_CSS } from '@/features/lovelace/presentation/gauge-css.constants';
import { SeriesLoader } from '@/features/lovelace/presentation/gauge-history.runtime';
import { linearGauge } from '@/features/lovelace/presentation/gauge-linear.runtime';
import { radialGauge } from '@/features/lovelace/presentation/gauge-radial.runtime';
import { ringsGauge } from '@/features/lovelace/presentation/gauge-rings.runtime';
import { scaleGaugeText } from '@/features/lovelace/presentation/gauge-svg.runtime';
import { tankGauge, thermometerGauge } from '@/features/lovelace/presentation/gauge-vessel.runtime';

type Config = CardConfig & GaugeConfig;

const SETTLE_MS = 90;
const REFRESH_MS = 5 * 60_000;
let counter = 0;

class DoshyGauge extends DoshyBase<Config> {
  static override spec = GAUGE_SPEC;
  private readonly uid = `g${++counter}`;
  private settled = false;
  private readonly loader = new SeriesLoader(() => this.requestPaint());

  protected override extraCss(): string {
    return GAUGE_CSS;
  }

  protected override entityIds(): string[] {
    return [...super.entityIds(), ...entityRefs(this.cfg.rings)];
  }

  protected override onConfig(): void {
    this.settled = false;
  }

  protected override afterPaint(_ctx: CardContext, view: View): void {
    scaleGaugeText(this.body);
    if (this.settled) return;
    this.settled = true;
    if (view.animated) window.setTimeout(() => this.requestPaint(), SETTLE_MS);
  }

  protected override content(ctx: CardContext, view: View): string {
    const c = this.cfg;
    const rings = c.style === 'rings';
    const period =
      !rings && c.entity && c.extremes && c.extremes !== 'none' ? c.extremes : undefined;
    if (period && c.entity)
      this.loader.ensure(
        this.hassObj,
        {
          ids: [c.entity],
          period: period === 'day' ? 'day' : period === 'week' ? 'week' : 'month',
          source: 'auto',
        },
        REFRESH_MS,
      );
    const history =
      period && c.entity
        ? this.loader.points(c.entity).map((p) => ({ t: p.t, v: p.v }))
        : undefined;
    const m = buildGaugeModel(ctx, c, {
      animated: view.animated && !this.settled,
      locale: this.hassObj?.locale?.language ?? this.hassObj?.language,
      uid: this.uid,
      history,
      historyLabel: period ? `last ${period}` : undefined,
    });
    const body =
      m.style === 'linear'
        ? linearGauge(ctx, m)
        : m.style === 'thermometer'
          ? thermometerGauge(ctx, m)
          : m.style === 'tank'
            ? tankGauge(ctx, m)
            : rings
              ? ringsGauge(ctx, m, c, parseRings(c.rings))
              : radialGauge(ctx, m);
    const name =
      c.show_label !== false && ctx.visible('label')
        ? `<div ${ctx.at('label', 'g-name dc-ellipsis')}>${ctx.text('label', c.label ?? ctx.name())}</div>`
        : '';
    const icon = !rings && ctx.visible('icon') ? ctx.icon('icon') : '';
    const head = name || icon ? `<div class="g-head">${icon}${name}</div>` : '';
    return `<div class="${cx('g', m.gone && 'g-gone')}" ${ctx.act('value')}>${head}<div class="g-main">${body}</div></div>`;
  }
}

defineCard(DoshyGauge);
