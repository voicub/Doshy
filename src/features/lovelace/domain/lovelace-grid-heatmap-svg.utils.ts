import type { ElementStyle } from '@/features/lovelace/domain/lovelace-config.model';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import {
  colorAt,
  fraction,
  legendGradient,
  legendSwatches,
  type ColorScale,
} from '@/features/lovelace/domain/lovelace-grid-scale.utils';
import {
  thinLabels,
  thinRows,
  type Fit,
  type FrameCell,
  type GridFrame,
} from '@/features/lovelace/domain/lovelace-grid-heatmap.utils';
import { colorValue, styleToSvg } from '@/features/lovelace/domain/lovelace-style.utils';

// The heatmap as markup: one SVG of rects (cells, empty cells, labels, the today ring) and the legend. Pure string building; every dynamic value is escaped.

export const CELL_SHAPES = ['square', 'round'] as const;
export type CellShape = (typeof CELL_SHAPES)[number];

export type LabelBox = { labelW: number; headerH: number };
const DEFAULT_LABEL_PX = 10;
const CHAR_RATIO = 0.7;
/** Row labels are one line tall: this many font sizes apart at least. */
const LINE_RATIO = 1.6;
const LABEL_PAD = 7;
const DEFAULT_RADIUS = 3.5;
const RADIUS_RATIO = 0.26;
/** Cells brighter than this fraction of the scale glow (when the cell style asks for glow), and at most this many do. */
const GLOW_FROM = 0.85;
const GLOW_MAX = 60;
const TODAY_PAD = 1.5;

/** The label size: the element's `font_size`, else `fallback` (10 px, larger on a wide card). */
export const labelPx = (s: ElementStyle | undefined, fallback = DEFAULT_LABEL_PX): number =>
  typeof s?.font_size === 'number' && s.font_size > 0 ? s.font_size : fallback;

/** The room the labels need: a column on the left for the row labels, a band on top for the column labels. */
export function labelBox(
  frame: GridFrame,
  rowPx: number,
  colPx: number,
  showRows: boolean,
  showCols: boolean,
): LabelBox {
  const longest = Math.max(0, ...frame.rowLabels.map((l) => l.text.length));
  return {
    labelW: showRows && longest ? Math.ceil(longest * rowPx * CHAR_RATIO) + LABEL_PAD : 0,
    headerH: showCols && frame.colLabels.length ? colPx + LABEL_PAD : 0,
  };
}

export type HeatSvgInput = {
  frame: GridFrame;
  values: ReadonlyMap<string, number>;
  scale: ColorScale;
  fit: Fit;
  box: LabelBox;
  shape: CellShape;
  cell: ElementStyle;
  empty: ElementStyle;
  labelX: ElementStyle;
  labelY: ElementStyle;
  today: ElementStyle;
  showToday: boolean;
  showTips: boolean;
  selectedKey: string | null;
  loading: boolean;
  /** formats a value for the tooltip */ format: (v: number) => string;
  /** the label size when the element sets none */ labelFallback: number;
  ariaLabel: string;
  noDataText: string;
  /** `data-act` attributes when cells run an action, else '' */ actAttrs: string;
};

const n1 = (v: number): number => Math.round(v * 10) / 10;

function radiusOf(i: HeatSvgInput, s: ElementStyle): number {
  const half = Math.min(i.fit.cellW, i.fit.cellH) / 2;
  if (typeof s.radius === 'number') return Math.min(half, Math.max(0, s.radius));
  return i.shape === 'round' ? half : Math.min(DEFAULT_RADIUS, half * 2 * RADIUS_RATIO);
}

function strokeOf(s: ElementStyle): string {
  const w = typeof s.border === 'number' && s.border > 0 ? Math.min(6, s.border) : 0;
  return w ? `stroke:${colorValue(s.border_color) || 'currentColor'};stroke-width:${w};` : '';
}

const opacityOf = (s: ElementStyle): string =>
  typeof s.opacity === 'number' ? `opacity:${Math.min(1, Math.max(0, s.opacity))};` : '';

function cellRects(i: HeatSvgInput): string {
  const { fit, box, frame } = i;
  const pitchX = fit.cellW + fit.gap;
  const pitchY = fit.cellH + fit.gap;
  const rCell = radiusOf(i, i.cell);
  const rEmpty = radiusOf(i, i.empty);
  const glowing =
    typeof i.cell.glow === 'number' && i.cell.glow > 0 ? Math.round(i.cell.glow * 0.12) : 0;
  const cellExtra = strokeOf(i.cell) + opacityOf(i.cell);
  const emptyExtra =
    strokeOf(i.empty) +
    opacityOf(i.empty) +
    (i.empty.background ? `fill:${colorValue(i.empty.background)};` : '');
  const showEmpty = i.empty.visible !== false;
  const showCell = i.cell.visible !== false;
  let glows = 0;
  const out: string[] = [];
  for (const c of frame.cells) {
    const v = i.values.get(c.key);
    const x = n1(box.labelW + c.col * pitchX);
    const y = n1(box.headerH + c.row * pitchY);
    const geo = `x="${x}" y="${y}" width="${n1(fit.cellW)}" height="${n1(fit.cellH)}"`;
    const sel = c.key === i.selectedKey ? ' sel' : '';
    const stagger = `--i:${c.col}`;
    if (v === undefined || i.loading) {
      if (!showEmpty) continue;
      const tip =
        i.showTips && !i.loading ? ` data-tip="${esc(`${c.title}\n${i.noDataText}`)}"` : '';
      out.push(
        `<rect class="hm-c hm-e${i.loading ? ' ld' : ''}${sel}" ${geo} rx="${n1(rEmpty)}" data-k="${esc(c.key)}" style="${stagger};${emptyExtra}"${tip}/>`,
      );
      continue;
    }
    if (!showCell) continue;
    const color = colorAt(i.scale, v);
    const glow =
      glowing && glows < GLOW_MAX && fraction(i.scale, v) >= GLOW_FROM
        ? `filter:drop-shadow(0 0 ${glowing}px ${color});`
        : '';
    if (glow) glows++;
    const tip = i.showTips
      ? ` data-tip="${esc(`${c.title}\n${i.format(v)}`)}" data-tip-color="${esc(color)}"`
      : '';
    out.push(
      `<rect class="hm-c${sel}" ${geo} rx="${n1(rCell)}" data-k="${esc(c.key)}" style="${stagger};fill:${color};${cellExtra}${glow}"${tip}/>`,
    );
  }
  return out.join('');
}

function labelsMarkup(i: HeatSvgInput): string {
  const { fit, box, frame } = i;
  const pitchX = fit.cellW + fit.gap;
  const pitchY = fit.cellH + fit.gap;
  const xPx = labelPx(i.labelX, i.labelFallback);
  const yPx = labelPx(i.labelY, i.labelFallback);
  const out: string[] = [];
  if (i.labelY.visible !== false && box.labelW)
    for (const l of thinRows(frame.rowLabels, pitchY, yPx * LINE_RATIO))
      out.push(
        `<text class="hm-l hm-ly" x="${n1(box.labelW - LABEL_PAD + 1)}" y="${n1(box.headerH + l.index * pitchY + fit.cellH / 2)}" text-anchor="end" font-size="${yPx}" style="${styleToSvg(i.labelY)}">${esc(l.text)}</text>`,
      );
  if (i.labelX.visible !== false && box.headerH) {
    const centred =
      frame.cols <= 31 &&
      frame.colLabels.length > 1 &&
      frame.colLabels.every((l) => l.text.length <= 2);
    for (const l of thinLabels(frame.colLabels, pitchX, xPx * CHAR_RATIO)) {
      const x = box.labelW + l.index * pitchX + (centred ? fit.cellW / 2 : 0);
      out.push(
        `<text class="hm-l hm-lx" x="${n1(x)}" y="${n1(box.headerH - LABEL_PAD + 1)}" text-anchor="${centred ? 'middle' : 'start'}" font-size="${xPx}" style="${styleToSvg(i.labelX)}">${esc(l.text)}</text>`,
      );
    }
  }
  return out.join('');
}

function todayRing(i: HeatSvgInput): string {
  if (!i.showToday || i.today.visible === false || !i.frame.nowKey) return '';
  const c = i.frame.cells.find((x) => x.key === i.frame.nowKey);
  if (!c) return '';
  const { fit, box } = i;
  const x = box.labelW + c.col * (fit.cellW + fit.gap) - TODAY_PAD;
  const y = box.headerH + c.row * (fit.cellH + fit.gap) - TODAY_PAD;
  const r = radiusOf(i, i.cell) + TODAY_PAD;
  return `<rect class="hm-today" x="${n1(x)}" y="${n1(y)}" width="${n1(fit.cellW + TODAY_PAD * 2)}" height="${n1(fit.cellH + TODAY_PAD * 2)}" rx="${n1(r)}" style="${styleToSvg(i.today)}"/>`;
}

/** The whole grid as one SVG string. */
export function heatSvg(i: HeatSvgInput): string {
  const { fit, box } = i;
  const w = n1(fit.width);
  const h = n1(box.headerH + fit.height);
  return `<svg class="hm-svg${i.loading ? ' loading' : ''}" role="img" aria-label="${esc(i.ariaLabel)}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${labelsMarkup(i)}<g class="hm-cells" ${i.actAttrs}>${cellRects(i)}</g>${todayRing(i)}</svg>`;
}

export type LegendView = {
  min: string;
  max: string;
  mid?: { text: string; at: number };
  gradient: string;
  swatches: { color: string; label: string }[];
};

/** What the legend shows: formatted ends, a gradient (smooth scales) or flat swatches (steps, levels), and the midpoint of a diverging scale. */
export function legendView(scale: ColorScale, format: (v: number) => string): LegendView {
  const swatches = legendSwatches(scale, format);
  const span = scale.max - scale.min;
  const mid =
    scale.kind === 'diverging' && span > 0
      ? { text: format(scale.mid), at: (scale.mid - scale.min) / span }
      : undefined;
  return {
    min: scale.kind === 'steps' ? '' : format(scale.min),
    max: scale.kind === 'steps' ? '' : format(scale.max),
    mid,
    gradient: swatches.length ? '' : legendGradient(scale),
    swatches,
  };
}

/** The legend as markup: `legendAttrs` is the `class` and `style` of the `legend` element. */
export function legendHtml(v: LegendView, legendAttrs: string): string {
  const bar = v.gradient
    ? `<div class="hm-lg-bar" style="background:${esc(v.gradient)}">${v.mid ? `<i class="hm-lg-mid" style="left:${+(v.mid.at * 100).toFixed(1)}%" title="${esc(v.mid.text)}"></i>` : ''}</div>`
    : `<div class="hm-lg-swatches">${v.swatches.map((s) => `<span class="hm-lg-sw" style="--sw:${esc(s.color)}"${s.label ? ` title="${esc(s.label)}"` : ''}><b></b>${s.label ? `<em>${esc(s.label)}</em>` : ''}</span>`).join('')}</div>`;
  return `<div ${legendAttrs}>${v.min ? `<span class="hm-lg-t">${esc(v.min)}</span>` : ''}${bar}${v.max ? `<span class="hm-lg-t">${esc(v.max)}</span>` : ''}</div>`;
}

/** The detail line: the cell that was tapped with its value, or the peak of the period. */
export function detailHtml(
  frame: GridFrame,
  values: ReadonlyMap<string, number>,
  format: (v: number) => string,
  selectedKey: string | null,
  peak: FrameCell | null,
): string {
  const pick = selectedKey ? frame.cells.find((x) => x.key === selectedKey) : peak;
  if (!pick) return '';
  const v = values.get(pick.key);
  if (selectedKey)
    return `<b>${esc(pick.title)}</b>: ${v === undefined ? 'no data' : esc(format(v))}`;
  return v === undefined ? '' : `Peak <b>${esc(format(v))}</b> on ${esc(pick.title)}`;
}
