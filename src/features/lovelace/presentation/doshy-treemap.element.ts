import { TREEMAP_SPEC } from '@/features/lovelace/domain/doshy-treemap.spec';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { clamp } from '@/features/lovelace/domain/lovelace-format.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import { blend } from '@/features/lovelace/domain/lovelace-shape-palette.utils';
import {
  buildTreemap,
  type TreemapCell,
  type TreemapModel,
} from '@/features/lovelace/domain/lovelace-shape-treemap-model.utils';
import {
  emptyMessage,
  percentText,
  readRows,
  valueText,
} from '@/features/lovelace/domain/lovelace-shape-rows.utils';
import { colorValue, styleToCss } from '@/features/lovelace/domain/lovelace-style.utils';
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
  tipOf,
  titleHtml,
} from '@/features/lovelace/presentation/shape-common.runtime';
import { TREEMAP_CSS } from '@/features/lovelace/presentation/treemap-styles.constants';

type TreemapConfig = CardConfig & {
  nested?: boolean;
  color_by?: 'group' | 'row' | 'value';
  color_low?: string;
  color_high?: string;
  palette?: 'look' | 'mono';
  label_content?: 'name' | 'name_value' | 'name_percent' | 'name_value_percent';
  show_icon?: boolean;
  gap?: number;
  corner?: number;
  chart_height?: number;
  decimals?: number;
};

const FALLBACK_WIDTH = 330;
const CARD_PAD = 24;
const HEADER = 20;
const LOW_DEFAULT = 'color-mix(in srgb, var(--ml-accent) 45%, #1b2230)';
const HIGH_DEFAULT = 'var(--ml-accent2)';

const px = (n: number): string => `${Math.round(n * 10) / 10}px`;

class DoshyTreemap extends DoshyBase<TreemapConfig> {
  static override spec = TREEMAP_SPEC;

  protected override extraCss(): string {
    return SHAPE_CSS + TREEMAP_CSS;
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
    const width = Math.max(120, (view.width || FALLBACK_WIDTH) - CARD_PAD);
    const height = clamp(c.chart_height ?? 280, 120, 900);
    const model = buildTreemap(rows, {
      nested: c.nested === true,
      width,
      height,
      gap: clamp(c.gap ?? 3, 0, 20),
      header: HEADER,
    });
    if (!model.cells.length)
      return head + emptyHtml('Every value is zero right now: nothing to draw.');
    const colors = this.colours(model, view);
    const frames = model.frames.map((f) => this.frame(ctx, f)).join('');
    const cells = model.cells
      .map((cell, i) => this.cell(ctx, cell, i, colors[i], model.total))
      .join('');
    return `${head}<div class="tm-map" style="height:${px(height)};--tm-r:${clamp(c.corner ?? 10, 0, 40)}px">${frames}${cells}</div>`;
  }

  /** One colour per cell: a row colour, else by group, row or value. */
  private colours(model: TreemapModel, view: View): string[] {
    const c = this.cfg;
    const by = c.color_by ?? 'row';
    const mode = c.palette ?? 'look';
    const groups = [...new Set(model.cells.map((x) => x.row.group?.trim() ?? ''))];
    const groupColors = paletteOf(view, groups.length, mode);
    const rowColors = paletteOf(view, model.cells.length, mode);
    const max = Math.max(...model.cells.map((x) => x.row.value ?? 0));
    const low = c.color_low ? colorValue(c.color_low) : LOW_DEFAULT;
    const high = c.color_high ? colorValue(c.color_high) : HIGH_DEFAULT;
    return model.cells.map((cell, i) => {
      if (cell.row.color) return colorValue(cell.row.color);
      if (by === 'group') return groupColors[groups.indexOf(cell.row.group?.trim() ?? '')];
      if (by === 'value') return blend(low, high, max > 0 ? (cell.row.value ?? 0) / max : 0);
      return rowColors[i];
    });
  }

  private frame(ctx: CardContext, f: TreemapModel['frames'][number]): string {
    if (!ctx.visible('group')) return '';
    const pos = `left:${px(f.rect.x)};top:${px(f.rect.y)};width:${px(f.rect.w)};height:${px(f.rect.h)}`;
    const label =
      f.header.h > 0 && ctx.visible('group_label')
        ? `<div ${ctx.at('group_label', 'tm-gl', undefined, `left:${px(f.rect.x)};top:${px(f.rect.y)};width:${px(f.rect.w)}`)}>${ctx.text('group_label', f.name)}</div>`
        : '';
    return `<div ${ctx.at('group', 'tm-frame', undefined, pos)} data-key="${esc(f.key)}"></div>${label}`;
  }

  private cell(
    ctx: CardContext,
    cell: TreemapCell,
    index: number,
    base: string,
    total: number,
  ): string {
    const c = this.cfg;
    const e = cell.row.entity;
    const st = ctx.style('cell', e);
    if (st.visible === false) return '';
    const { rect, row } = cell;
    const locale = this.hass?.locale?.language ?? this.hass?.language;
    const content = c.label_content ?? 'name_value_percent';
    const value = valueText(row.value, row.unit, c.decimals, locale);
    const pct = percentText(cell.frac, locale);
    const area = Math.sqrt(rect.w * rect.h);
    const font = clamp(area / 8.5, 11, 22);
    const showName = rect.w >= 46 && rect.h >= 26 && ctx.visible('name', e);
    const wantValue = content.includes('value');
    const wantPct = content.includes('percent');
    const roomy = rect.h >= 44 && rect.w >= 62;
    const inline = rect.w >= 128 && wantValue && wantPct;
    const showValue = roomy && wantValue && ctx.visible('value', e);
    const showPct = roomy && wantPct && ctx.visible('percent', e) && (inline || !wantValue);
    const showIcon =
      c.show_icon !== false && rect.w >= 64 && rect.h >= 40 && ctx.visible('icon', e);
    const fill = typeof st.fill === 'number' ? clamp(st.fill, 0, 1) : 1;
    const own = colorValue(st.color) || base;
    const bg =
      fill < 1 ? `--tm-bg:color-mix(in srgb, ${own} ${Math.round(fill * 100)}%, transparent);` : '';
    const style = `left:${px(rect.x)};top:${px(rect.y)};width:${px(rect.w)};height:${px(rect.h)};--c:${own};--i:${Math.min(index, 20)};${bg}font-size:${font.toFixed(1)}px;${styleToCss({ ...st, color: undefined, opacity: undefined, fill: undefined, visible: undefined })}`;
    const iconHtml = showIcon ? ctx.icon('icon', e, row.icon) : '';
    const nameHtml = showName
      ? `<span ${ctx.at('name', 'tm-name dc-ellipsis', e)}><span>${ctx.text('name', row.name, e)}</span></span>`
      : '';
    const line2 = [
      showValue
        ? `<span ${ctx.at('value', 'tm-val', e)}>${ctx.text('value', value, e)}</span>`
        : '',
      showPct
        ? `<span ${ctx.at('percent', 'tm-pct', e)}>${ctx.text('percent', pct, e)}</span>`
        : '',
    ]
      .filter(Boolean)
      .join(inline ? ' &middot; ' : '');
    const tip = tipOf(
      row.name,
      `${value} (${pct} of ${valueText(total, row.unit, c.decimals, locale)})`,
      row.group ? `in ${row.group}` : undefined,
    );
    const act = e ? ctx.act('cell', e) : 'role="button" tabindex="0"';
    return `<div data-key="${esc(cell.key)}" ${act} class="tm-cell ${ctx.anim('cell', e)}" style="${esc(style)}" data-tip="${tip}" data-tip-color="${esc(own)}" aria-label="${esc(`${row.name}: ${value}`)}"><div class="tm-in"><div class="tm-top">${iconHtml}${nameHtml}</div>${line2 ? `<div class="tm-line">${line2}</div>` : ''}</div></div>`;
  }
}

defineCard(DoshyTreemap);
