import { PIE_SPEC, type PieVariant } from '@/features/lovelace/domain/doshy-pie.spec';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { clamp } from '@/features/lovelace/domain/lovelace-format.utils';
import { esc, cx } from '@/features/lovelace/domain/lovelace-html.utils';
import { shade } from '@/features/lovelace/domain/lovelace-shape-palette.utils';
import {
  buildPie,
  OTHER_KEY,
  pieGeometry,
  type PieScene,
  type PieSlice,
} from '@/features/lovelace/domain/lovelace-shape-pie-scene.utils';
import {
  countDecimals,
  emptyMessage,
  percentText,
  readRows,
  splitUnit,
  valueText,
  type ShapeRow,
} from '@/features/lovelace/domain/lovelace-shape-rows.utils';
import { colorValue, styleToCss } from '@/features/lovelace/domain/lovelace-style.utils';
import { defineCard } from '@/features/lovelace/presentation/card-define.runtime';
import {
  DoshyBase,
  type CardConfig,
  type View,
} from '@/features/lovelace/presentation/doshy-base.element';
import { pieSvg } from '@/features/lovelace/presentation/pie-svg.utils';
import { PIE_CSS } from '@/features/lovelace/presentation/pie-styles.constants';
import {
  emptyHtml,
  fireRowAction,
  legendHtml,
  paletteOf,
  SHAPE_CSS,
  titleHtml,
  type LegendItem,
} from '@/features/lovelace/presentation/shape-common.runtime';

type PieConfig = CardConfig & {
  variant?: PieVariant;
  sort?: 'desc' | 'asc' | 'none';
  inner_radius?: number;
  start_angle?: number;
  slice_gap?: number;
  corner?: number;
  rose_mode?: 'area' | 'radius';
  other_min_percent?: number;
  other_top?: number;
  other_label?: string;
  labels?: 'outside' | 'inside' | 'none';
  label_content?: 'percent' | 'value' | 'name' | 'name_percent';
  label_min_percent?: number;
  center?: 'total' | 'largest' | 'count' | 'none';
  center_label?: string;
  legend?: 'auto' | 'bottom' | 'right' | 'none';
  legend_content?: 'percent' | 'value' | 'none';
  legend_toggle?: boolean;
  explode?: boolean;
  explode_distance?: number;
  palette?: 'look' | 'mono';
  max_size?: number;
  decimals?: number;
};

const SIDE_LEGEND_MIN_WIDTH = 520;
const FALLBACK_WIDTH = 300;
const CARD_PAD = 24;
const MIN_PIE_PX = 100;
const OTHER_COLOR = 'color-mix(in srgb, var(--ml-text) 38%, var(--ml-bg2))';

type PieColours = {
  base: (s: PieSlice) => string;
  item: (key: string) => string;
  group: (i: number) => string;
};

class DoshyPie extends DoshyBase<PieConfig> {
  static override spec = PIE_SPEC;
  private selected: string | null = null;
  private readonly hiddenKeys = new Set<string>();

  constructor() {
    super();
    this.shell.addEventListener('click', (e) => this.clicked(e));
    this.shell.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      if ((e.target as Element | null)?.closest('[data-leg],[data-slice]')) this.clicked(e);
    });
  }

  protected override extraCss(): string {
    return SHAPE_CSS + PIE_CSS;
  }

  protected override onConfig(): void {
    this.selected = null;
    this.hiddenKeys.clear();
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

  private clicked(e: Event): void {
    const target = e.target as Element | null;
    const leg = target?.closest<HTMLElement>('[data-leg]');
    if (leg && this.cfg.legend_toggle !== false) {
      const key = leg.dataset.leg ?? '';
      if (this.hiddenKeys.has(key)) this.hiddenKeys.delete(key);
      else this.hiddenKeys.add(key);
      if (this.selected === key) this.selected = null;
      this.requestPaint();
      return;
    }
    const sl = target?.closest<HTMLElement>('[data-slice]');
    const next = sl ? (sl.dataset.slice ?? null) : null;
    const key = next === this.selected ? null : next;
    if (key === this.selected) return;
    this.selected = key;
    this.requestPaint();
  }

  // ---- colours -------------------------------------------------------------------------------------------------------------------

  private colours(scene: PieScene, view: View, variant: PieVariant): PieColours {
    const mode = this.cfg.palette ?? 'look';
    const itemColors = paletteOf(view, scene.items.length, mode);
    const groupColors = paletteOf(view, scene.groups.length, mode);
    const index = new Map(scene.items.map((it, i) => [it.key, i]));
    const own = (key: string) => {
      const it = scene.items.find((i) => i.key === key);
      return it?.color ? colorValue(it.color) : '';
    };
    const item = (key: string): string =>
      key === OTHER_KEY
        ? OTHER_COLOR
        : own(key) || itemColors[index.get(key) ?? 0] || 'var(--ml-accent)';
    const group = (i: number): string => groupColors[i] ?? 'var(--ml-accent)';
    const base = (s: PieSlice): string => {
      if (variant !== 'sunburst') return item(s.key);
      if (s.ring === 1) return group(s.groupIndex);
      if (own(s.key)) return own(s.key);
      return s.item.key === OTHER_KEY
        ? OTHER_COLOR
        : shade(group(s.groupIndex), 0.12 + (0.42 * s.leafIndex) / Math.max(1, s.leafCount));
    };
    return { base, item, group };
  }

  // ---- content -------------------------------------------------------------------------------------------------------------------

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
    const variant: PieVariant = c.variant ?? 'donut';
    const labels = c.labels ?? 'outside';
    const geom = pieGeometry(variant, labels === 'outside');
    const scene = buildPie(rows, {
      variant,
      sort: c.sort ?? 'desc',
      minPercent: c.other_min_percent ?? 0,
      top: c.other_top ?? 0,
      otherLabel: c.other_label ?? 'Other',
      hidden: this.hiddenKeys,
      inner: clamp(c.inner_radius ?? 0.62, 0.2, 0.9),
      start: c.start_angle ?? 0,
      gap: clamp(c.slice_gap ?? 2, 0, 16),
      corner: clamp(c.corner ?? 3, 0, 12),
      roseMode: c.rose_mode ?? 'area',
      ...geom,
    });
    if (!scene.items.length)
      return head + emptyHtml('Every value is zero right now: nothing to draw.');
    if (this.selected && !scene.slices.some((s) => s.key === this.selected)) this.selected = null;
    const col = this.colours(scene, view, variant);
    const colorOf = (s: PieSlice): string => col.base(s);
    const locale = this.hass?.locale?.language ?? this.hass?.language;
    const side =
      c.legend === 'right' ||
      (c.legend !== 'bottom' && c.legend !== 'none' && view.width >= SIDE_LEGEND_MIN_WIDTH);
    const avail = (view.width || FALLBACK_WIDTH) - CARD_PAD;
    const px = Math.round(clamp(side ? avail * 0.5 : avail, MIN_PIE_PX, c.max_size ?? 340));
    const top = scene.slices
      .filter((s) => s.ring === (variant === 'sunburst' ? 2 : 1))
      .slice(0, 6)
      .map((s) => `${s.item.name} ${percentText(s.frac, locale)}`);
    const svg = pieSvg(
      {
        ctx,
        scene,
        geom,
        variant,
        colorOf,
        selected: this.selected,
        explode: c.explode === false ? 0 : (c.explode_distance ?? 9),
        labels,
        content: c.label_content ?? 'percent',
        minPercent: c.label_min_percent ?? 4,
        decimals: c.decimals,
        locale,
        corner: clamp(c.corner ?? 3, 0, 12),
      },
      `${variant} chart: ${top.join(', ')}`,
    );
    const legend =
      c.legend === 'none'
        ? ''
        : legendHtml(ctx, this.legendItems(ctx, scene, col, variant, locale), {
            toggle: c.legend_toggle !== false,
            side,
          });
    const chart = `<div class="pie-wrap ${variant}" style="width:${px}px;aspect-ratio:${geom.w}/${geom.h};--pie-k:${(geom.w / px).toFixed(3)}">${svg}${this.centre(ctx, scene, geom, px, variant, locale, rows)}</div>`;
    return `${head}<div class="${cx('pie-body', side && 'side')}">${chart}${legend}</div>`;
  }

  private legendItems(
    ctx: CardContext,
    scene: PieScene,
    col: PieColours,
    variant: PieVariant,
    locale?: string,
  ): LegendItem[] {
    const mode = this.cfg.legend_content ?? 'percent';
    const detailOf = (value: number, unit: string, frac: number | null): string => {
      if (mode === 'none') return '';
      if (mode === 'value' || frac === null)
        return valueText(value, unit, this.cfg.decimals, locale);
      return percentText(frac, locale);
    };
    if (variant === 'sunburst') {
      return scene.groups.map((g, i) => {
        const slice = scene.slices.find((s) => s.ring === 1 && s.key === g.key);
        const off = this.hiddenKeys.has(g.key);
        return {
          key: g.key,
          name: g.name,
          color: col.group(i),
          off,
          detail: off
            ? ''
            : detailOf(g.value, scene.items[0]?.unit ?? '', slice ? slice.frac : null),
        };
      });
    }
    return scene.items.map((it) => {
      const slice = scene.slices.find((s) => s.key === it.key);
      const own = colorValue(ctx.style('slice', it.entity).color);
      return {
        key: it.key,
        name: it.name,
        color: own || col.item(it.key),
        off: this.hiddenKeys.has(it.key),
        entity: it.entity,
        detail: slice ? detailOf(it.value, it.unit, slice.frac) : '',
      };
    });
  }

  /** The centre: the total (or the largest, or the count), or the slice that was tapped. The value is a count-up number. */
  private centre(
    ctx: CardContext,
    scene: PieScene,
    geom: { w: number; h: number; cy: number },
    px: number,
    variant: PieVariant,
    locale: string | undefined,
    rows: readonly ShapeRow[],
  ): string {
    const c = this.cfg;
    const picked = this.selected ? scene.slices.find((s) => s.key === this.selected) : undefined;
    if (!picked && (c.center === 'none' || variant === 'pie')) return '';
    const shown = scene.slices.filter((s) => s.ring === (variant === 'sunburst' ? 2 : 1));
    const unit = rows.find((r) => r.value !== null)?.unit ?? '';
    let value: number;
    let caption: string;
    let detail = '';
    let valueUnit = unit;
    if (picked) {
      value = picked.item.value;
      valueUnit = picked.item.unit;
      caption = esc(picked.item.name);
      detail = esc(
        picked.ring === 2 && picked.item.group
          ? `${percentText(picked.frac, locale)} of total, in ${picked.item.group}`
          : `${percentText(picked.frac, locale)} of total`,
      );
    } else if (c.center === 'count') {
      value = shown.length;
      valueUnit = '';
      caption = ctx.text('center_label', c.center_label === undefined ? 'Slices' : c.center_label);
    } else if (c.center === 'largest') {
      const big = shown.reduce((m, s) => (s.item.value > m.item.value ? s : m), shown[0]);
      value = big?.item.value ?? 0;
      caption = esc(big?.item.name ?? '');
    } else {
      value = scene.total;
      caption = c.center_label === '' ? '' : ctx.text('center_label', c.center_label ?? 'Total');
    }
    const sp = splitUnit(value, valueUnit);
    const dec = countDecimals(sp.value, c.decimals);
    const hole = Math.max(scene.hole, 1) * 2 * (px / geom.w);
    const font = clamp(hole * 0.2, 13, 40);
    const half = variant === 'half';
    const pos = `left:50%;top:${((geom.cy / geom.h) * 100).toFixed(2)}%;max-width:${Math.round(hole * 0.88)}px;font-size:${font.toFixed(1)}px;transform:translate(-50%,${half ? '-92%' : '-50%'})`;
    const valueHtml = ctx.visible('center_value')
      ? `<div ${ctx.at('center_value', 'pie-cv dc-value')}><span data-count="${sp.value}" data-dec="${dec}" data-keep>${esc(sp.value.toFixed(dec))}</span>${sp.unit ? `<span class="pie-cu">${esc(sp.unit)}</span>` : ''}</div>`
      : '';
    const capHtml =
      caption && ctx.visible('center_label')
        ? `<div ${ctx.at(picked ? 'center_detail' : 'center_label', 'pie-cl dc-ellipsis')}>${caption}</div>`
        : '';
    const detHtml =
      detail && ctx.visible('center_detail')
        ? `<div ${ctx.at('center_detail', 'pie-cd')}>${detail}</div>`
        : '';
    return `<div class="${cx('pie-center', variant === 'pie' && 'chip')}" style="${pos}">${valueHtml}${capHtml}${detHtml}</div>`;
  }
}

defineCard(DoshyPie);
