import { clamp } from '@/features/lovelace/domain/lovelace-format.utils';

// The geometry of the live Sankey layout: columns of bars whose heights follow power, and bands between them whose thickness follows power. Pure.

export type SankeyNodeIn = { id: string; w: number };
export type SankeyLinkIn = { id: string; from: string; to: string; w: number };

export type SankeyInput = {
  width: number;
  height: number;
  /** columns left to right; links go from a column to the next one */ columns: readonly (readonly SankeyNodeIn[])[];
  links: readonly SankeyLinkIn[];
  /** space left and right for the labels, px */ gutter: number;
  barWidth?: number;
};

export type SankeyBar = {
  id: string;
  col: number;
  x: number;
  y: number;
  w: number;
  h: number;
  value: number;
};
export type SankeyBand = {
  id: string;
  from: string;
  to: string;
  /** the centre line */ d: string;
  /** the filled band */ area: string;
  thickness: number;
  value: number;
  /** y at the left end, middle */ y0: number;
  y1: number;
};
export type SankeyLayout = { bars: SankeyBar[]; bands: SankeyBand[]; scale: number };

const MIN_BAR = 4;
const NODE_GAP = 10;
const f = (n: number): string => (Math.round(n * 10) / 10).toString();

/** Bars and bands. `scale` is px per watt. Nodes without power are left out; a column with no power at all keeps the others honest. */
export function sankeyLayout(i: SankeyInput): SankeyLayout {
  const barW = i.barWidth ?? 12;
  const cols = i.columns.map((c) => c.filter((n) => n.w > 0));
  const innerH = Math.max(40, i.height);
  const totals = cols.map((c) => c.reduce((a, n) => a + n.w, 0));
  const fits = cols.map((c, k) =>
    totals[k] > 0 ? (innerH - NODE_GAP * Math.max(0, c.length - 1)) / totals[k] : Infinity,
  );
  const scale = Math.min(...fits.filter(Number.isFinite), 1);
  const colCount = Math.max(1, cols.length);
  const left = i.gutter;
  const span = Math.max(40, i.width - 2 * i.gutter - barW);
  const xOf = (k: number): number => left + (colCount === 1 ? 0 : (span * k) / (colCount - 1));

  const bars: SankeyBar[] = [];
  const byId = new Map<string, SankeyBar>();
  cols.forEach((c, k) => {
    const heights = c.map((n) => Math.max(MIN_BAR, n.w * scale));
    const used = heights.reduce((a, h) => a + h, 0) + NODE_GAP * Math.max(0, c.length - 1);
    let y = (innerH - used) / 2;
    c.forEach((n, idx) => {
      const bar: SankeyBar = {
        id: n.id,
        col: k,
        x: xOf(k),
        y,
        w: barW,
        h: heights[idx],
        value: n.w,
      };
      bars.push(bar);
      byId.set(n.id, bar);
      y += heights[idx] + NODE_GAP;
    });
  });

  // stack the bands inside the bars in the order of the bars they connect to, so bands do not cross needlessly
  const out = new Map<string, number>();
  const into = new Map<string, number>();
  const live = i.links.filter((l) => l.w > 0 && byId.has(l.from) && byId.has(l.to));
  const order = (id: string): number => byId.get(id)?.y ?? 0;
  const bands: SankeyBand[] = [];
  for (const l of [...live].sort(
    (a, b) => order(a.to) - order(b.to) || order(a.from) - order(b.from),
  )) {
    const a = byId.get(l.from)!;
    const b = byId.get(l.to)!;
    const t = clamp(l.w * scale, 1.5, Math.min(a.h, b.h));
    const oa = out.get(l.from) ?? 0;
    out.set(l.from, oa + t);
    bands.push({
      id: l.id,
      from: l.from,
      to: l.to,
      d: '',
      area: '',
      thickness: t,
      value: l.w,
      y0: a.y + oa + t / 2,
      y1: 0,
    });
  }
  const inOrder = [...bands].sort(
    (a, b) => order(a.from) - order(b.from) || order(a.to) - order(b.to),
  );
  for (const band of inOrder) {
    const b = byId.get(band.to)!;
    const a = byId.get(band.from)!;
    const ob = into.get(band.to) ?? 0;
    into.set(band.to, ob + band.thickness);
    band.y1 = b.y + ob + band.thickness / 2;
    const x0 = a.x + a.w;
    const x1 = b.x;
    const xm = (x0 + x1) / 2;
    band.d = `M${f(x0)} ${f(band.y0)}C${f(xm)} ${f(band.y0)} ${f(xm)} ${f(band.y1)} ${f(x1)} ${f(band.y1)}`;
    const h = band.thickness / 2;
    band.area = `M${f(x0)} ${f(band.y0 - h)}C${f(xm)} ${f(band.y0 - h)} ${f(xm)} ${f(band.y1 - h)} ${f(x1)} ${f(band.y1 - h)}L${f(x1)} ${f(band.y1 + h)}C${f(xm)} ${f(band.y1 + h)} ${f(xm)} ${f(band.y0 + h)} ${f(x0)} ${f(band.y0 + h)}Z`;
  }
  return { bars, bands, scale };
}
