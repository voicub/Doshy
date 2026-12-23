import { BAR_SPEC, type BarMode } from '@/features/lovelace/domain/doshy-bar.spec';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { clamp, formatNumber } from '@/features/lovelace/domain/lovelace-format.utils';
import { cx } from '@/features/lovelace/domain/lovelace-html.utils';
import { buildBars } from '@/features/lovelace/domain/lovelace-shape-bar-model.utils';
import type { BandInput } from '@/features/lovelace/domain/lovelace-shape-bar.utils';
import { emptyMessage, readRows } from '@/features/lovelace/domain/lovelace-shape-rows.utils';
import { styleToCss } from '@/features/lovelace/domain/lovelace-style.utils';
import { barRowHtml, type BarDraw } from '@/features/lovelace/presentation/bar-html.utils';
import { BAR_CSS } from '@/features/lovelace/presentation/bar-styles.constants';
import { defineCard } from '@/features/lovelace/presentation/card-define.runtime';
import {
  DoshyBase,
  type CardConfig,
  type View,
} from '@/features/lovelace/presentation/doshy-base.element';
import {
  emptyHtml,
  fireRowAction,
  paletteOf,
  SHAPE_CSS,
  titleHtml,
} from '@/features/lovelace/presentation/shape-common.runtime';

type BarConfig = CardConfig & {
  mode?: BarMode;
  layout?: 'horizontal' | 'vertical';
  sort?: 'none' | 'desc' | 'asc';
  top?: number;
  show_rank?: boolean;
  min?: number;
  max?: number;
  target?: number;
  bands?: BandInput[];
  label_layout?: 'auto' | 'above' | 'left';
  value_position?: 'end' | 'inside' | 'none';
  show_icon?: boolean;
  show_name?: boolean;
  thickness?: number;
  gap?: number;
  rounded?: boolean;
  grid?: boolean;
  chart_height?: number;
  decimals?: number;
};

const WIDE = 520;
const MAX_STACK_COLOURS = 8;
const CARD_PAD = 32;
const ROW_GAP = 10;
const VALUE_COL = 76;
const TIGHT_COLUMN = 58;
const TIGHTER_COLUMN = 38;

class DoshyBar extends DoshyBase<BarConfig> {
  static override spec = BAR_SPEC;

  protected override extraCss(): string {
    return SHAPE_CSS + BAR_CSS;
  }

  protected override fire(
    id: string,
    entity: string | undefined,
    kind: 'tap_action' | 'hold_action' | 'double_tap_action',
  ): void {
    if (
      kind === 'tap_action' &&
      !this.cfg.elements?.[id]?.tap_action &&
      fireRowAction(this, this.hassObj, this.cfg, entity)
    )
      return;
    super.fire(id, entity, kind);
  }

  protected override content(ctx: CardContext, view: View): string {
    const c = this.cfg;
    this.tipCss = styleToCss(ctx.style('tooltip'));
    const rows = readRows(c, ctx.states);
    const configured = Array.isArray(c.entities)
      ? c.entities.length > 0
      : !!c.entity && !!c.attribute;
    const head = titleHtml(ctx);
    const msg = emptyMessage(rows, ctx.states, configured);
    if (msg) return head + emptyHtml(msg);
    const mode = c.mode ?? 'bars';
    const vertical = c.layout === 'vertical';
    const model = buildBars(rows, {
      mode,
      sort: c.sort,
      top: c.top,
      min: c.min,
      max: c.max,
      target: c.target,
      bands: c.bands,
    });
    const thickness = clamp(c.thickness ?? 12, 3, 64);
    const wide = (view.width || 360) >= WIDE;
    const nameAbove = c.label_layout === 'above' || (c.label_layout !== 'left' && !wide);
    const locale = this.hass?.locale?.language ?? this.hass?.language;
    const draw: BarDraw = {
      ctx,
      mode,
      vertical,
      nameAbove,
      valuePosition: c.value_position ?? 'end',
      showIcon: c.show_icon !== false,
      showName: c.show_name !== false,
      showRank: c.show_rank ?? mode === 'ranking',
      thickness: vertical ? Math.max(thickness, 14) : thickness,
      rounded: c.rounded !== false,
      grid: c.grid === true,
      ticks: model.ticks,
      decimals: c.decimals,
      locale,
      trackPx: 0,
      palette: paletteOf(
        view,
        Math.min(MAX_STACK_COLOURS, Math.max(1, ...model.rows.map((r) => r.segments.length))),
      ),
    };
    draw.trackPx = this.trackPx(view.width || 360, draw);
    const radius = c.rounded === false ? '3px' : `${Math.ceil(draw.thickness / 2)}px`;
    const vars = `--br-gap:${clamp(c.gap ?? 12, 0, 40)}px;--br-r:${radius};--br-h:${clamp(c.chart_height ?? 180, 80, 600)}px`;
    const items = model.rows.map((m) => barRowHtml(m, draw)).join('');
    const axis =
      draw.grid && !vertical && ctx.visible('axis') ? this.axis(ctx, model.ticks, draw) : '';
    const colPx = vertical ? this.columnPx(view.width || 360, model.rows.length) : Infinity;
    return `${head}<div class="${vertical ? cx('br-cols', colPx < TIGHT_COLUMN && 'tight', colPx < TIGHTER_COLUMN && 'tighter') : 'br-rows'}" style="${vars}">${items}${axis}</div>`;
  }

  /** About how wide a horizontal track is (card padding, rank, icon, name column and value column taken off). */
  private trackPx(width: number, d: BarDraw): number {
    const inner = width - CARD_PAD;
    if (d.nameAbove) return inner;
    const name = d.showName ? inner * 0.3 + ROW_GAP : 0;
    const value = d.valuePosition === 'end' ? VALUE_COL + ROW_GAP : 0;
    return inner - (d.showRank ? 22 + ROW_GAP : 0) - (d.showIcon ? 32 + ROW_GAP : 0) - name - value;
  }

  /** About how wide one column of a vertical bar chart is. */
  private columnPx(width: number, count: number): number {
    const gap = clamp(this.cfg.gap ?? 12, 0, 40);
    return (width - CARD_PAD - gap * (count - 1)) / Math.max(1, count);
  }

  private axis(
    ctx: CardContext,
    ticks: readonly { value: number; at: number }[],
    d: BarDraw,
  ): string {
    const labels = ticks
      .map(
        (t) =>
          `<span ${ctx.at('axis', '', undefined, `left:${t.at * 100}%`)}>${formatNumber(t.value, d.decimals)}</span>`,
      )
      .join('');
    if (d.nameAbove)
      return `<div class="${cx('br-axis above')}"><div class="br-axis-scale">${labels}</div></div>`;
    const pad =
      (d.showRank ? '<span style="width:22px;flex:none"></span>' : '') +
      (d.showIcon ? '<span style="width:32px;flex:none"></span>' : '') +
      (d.showName ? '<span style="flex:0 0 30%"></span>' : '');
    return `<div class="br-axis">${pad}<div class="br-axis-scale">${labels}</div>${d.valuePosition === 'end' ? '<span style="flex:0 0 5.4em"></span>' : ''}</div>`;
  }
}

defineCard(DoshyBar);
