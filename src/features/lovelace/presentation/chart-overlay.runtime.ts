import { fullTimeLabel } from '@/features/lovelace/domain/lovelace-chart-axes.utils';
import { rowsAt, tipLeft, type HitRow } from '@/features/lovelace/domain/lovelace-chart-hit.utils';
import type { ChartScene } from '@/features/lovelace/domain/lovelace-chart-scene.model';
import { withUnit } from '@/features/lovelace/domain/lovelace-format.utils';

// The live layer over the plot: crosshair, dots on the hovered points, the tooltip and the zoom selection. It is drawn straight into a `data-keep` element (no repaint of the card on
// every pointer move), from the scene the card painted last.

const NS = 'http://www.w3.org/2000/svg';

export type OverlayStyle = {
  /** `style` attribute of the crosshair line */ cross: string;
  /** CSS of the tooltip box (the `tooltip` element) */ tip: string;
  decimals?: number;
  locale?: string;
};

const svg = (tag: string, attrs: Record<string, string>): SVGElement => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el as SVGElement;
};

export class ChartOverlay {
  private readonly layer: SVGSVGElement;
  private readonly column: SVGRectElement;
  private readonly line: SVGPathElement;
  private readonly dots: SVGGElement;
  private readonly sel: SVGRectElement;
  private readonly tip: HTMLDivElement;

  constructor(private readonly host: HTMLElement) {
    this.layer = svg('svg', { class: 'ch-xh' }) as SVGSVGElement;
    this.column = svg('rect', { class: 'ch-col' }) as SVGRectElement;
    this.line = svg('path', { class: 'ch-cross' }) as SVGPathElement;
    this.dots = svg('g', {}) as SVGGElement;
    this.sel = svg('rect', { class: 'ch-sel' }) as SVGRectElement;
    this.layer.append(this.column, this.line, this.dots, this.sel);
    this.tip = document.createElement('div');
    this.tip.className = 'ch-tip';
    this.tip.setAttribute('role', 'status');
    this.host.replaceChildren(this.layer, this.tip);
    this.hide();
  }

  /** The time of the crosshair now, or null. */
  at: number | null = null;

  /** Draw the crosshair and tooltip at the (snapped) time `t`. Returns false when no series has a point there. */
  show(scene: ChartScene, t: number, style: OverlayStyle, pointerY?: number): boolean {
    const rows = rowsAt(
      scene.series.map((s) => s.hit),
      t,
    );
    if (!rows.length) return this.hide();
    const { plot } = scene;
    const x = scene.x(t);
    this.at = t;
    this.layer.setAttribute('viewBox', `0 0 ${scene.size.w} ${scene.size.h}`);
    this.layer.setAttribute('width', String(scene.size.w));
    this.layer.setAttribute('height', String(scene.size.h));
    if (scene.slot) {
      this.column.setAttribute('x', String(x - scene.slot.px / 2));
      this.column.setAttribute('y', String(plot.y));
      this.column.setAttribute('width', String(scene.slot.px));
      this.column.setAttribute('height', String(plot.h));
      this.column.removeAttribute('display');
      this.line.setAttribute('display', 'none');
    } else {
      this.column.setAttribute('display', 'none');
      this.line.setAttribute('d', `M${x} ${plot.y}V${plot.y + plot.h}`);
      this.line.setAttribute('style', style.cross);
      this.line.removeAttribute('display');
    }
    this.dots.replaceChildren(
      ...rows.map((r) => {
        const g = scene.series.find((s) => s.plan.key === r.key);
        return svg('circle', {
          cx: String(x),
          cy: String(r.y),
          r: '4.5',
          style: `fill:${g?.color ?? 'currentColor'};stroke:var(--ml-bg1);stroke-width:1.5`,
        });
      }),
    );
    this.fillTip(scene, rows, t, style);
    const w = this.tip.offsetWidth;
    const h = this.tip.offsetHeight;
    const avg = rows.reduce((a, r) => a + r.y, 0) / rows.length;
    const topWanted = (pointerY ?? avg) - h - 14;
    this.tip.style.left = `${tipLeft(x, w, scene.size.w)}px`;
    this.tip.style.top = `${Math.max(2, Math.min(scene.size.h - h - 2, topWanted < plot.y ? avg + 18 : topWanted))}px`;
    this.tip.hidden = false;
    this.layer.style.display = '';
    this.sel.setAttribute('display', 'none');
    return true;
  }

  private fillTip(
    scene: ChartScene,
    rows: readonly HitRow[],
    t: number,
    style: OverlayStyle,
  ): void {
    const span = scene.window.to - scene.window.from;
    const head = document.createElement('div');
    head.className = 'ch-tip-time';
    head.textContent = fullTimeLabel(t, span, style.locale);
    const lines = rows.map((r) => {
      const g = scene.series.find((s) => s.plan.key === r.key);
      const row = document.createElement('div');
      row.className = 'ch-tip-row';
      const sw = document.createElement('i');
      sw.style.background = g?.color ?? 'currentColor';
      const name = document.createElement('span');
      name.className = 'ch-tip-name';
      name.textContent = g?.label ?? r.key;
      const val = document.createElement('b');
      val.textContent = withUnit(r.v, g?.unit ?? '', style.decimals, style.locale);
      row.append(sw, name, val);
      return row;
    });
    this.tip.style.cssText = style.tip;
    this.tip.replaceChildren(head, ...lines);
    this.tip.hidden = false;
  }

  /** The zoom selection rectangle between two x positions. */
  select(scene: ChartScene, x0: number, x1: number): void {
    this.hideCrosshair();
    const { plot } = scene;
    const a = Math.max(plot.x, Math.min(x0, x1));
    const b = Math.min(plot.x + plot.w, Math.max(x0, x1));
    this.sel.setAttribute('x', String(a));
    this.sel.setAttribute('y', String(plot.y));
    this.sel.setAttribute('width', String(Math.max(0, b - a)));
    this.sel.setAttribute('height', String(plot.h));
    this.sel.removeAttribute('display');
  }

  private hideCrosshair(): void {
    this.tip.hidden = true;
    this.column.setAttribute('display', 'none');
    this.line.setAttribute('display', 'none');
    this.dots.replaceChildren();
    this.at = null;
  }

  hide(): false {
    this.hideCrosshair();
    this.sel.setAttribute('display', 'none');
    return false;
  }
}
