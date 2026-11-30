import { expect, test } from 'vitest';
import { fitGrid, gridFrame } from '@/features/lovelace/domain/lovelace-grid-heatmap.utils';
import {
  heatSvg,
  labelBox,
  labelPx,
  legendHtml,
  legendView,
  type HeatSvgInput,
} from '@/features/lovelace/domain/lovelace-grid-heatmap-svg.utils';
import { buildScale } from '@/features/lovelace/domain/lovelace-grid-scale.utils';

const NOW = new Date(2026, 10, 30, 12).getTime();
const frame = gridFrame({
  mode: 'calendar',
  now: NOW,
  range: 'weeks',
  count: 3,
  weekStart: 'monday',
  locale: 'en-US',
});
const scale = buildScale(
  { kind: 'sequential', low: '#000000', high: '#ffffff', neutral: '#808080' },
  0,
  10,
);
const box = labelBox(frame, 10, 10, true, true);
const fit = fitGrid({
  avail: 300,
  cols: frame.cols,
  rows: frame.rows,
  gap: 3,
  cellSize: 0,
  labelW: box.labelW,
  square: true,
});

const input = (over: Partial<HeatSvgInput> = {}): HeatSvgInput => ({
  frame,
  values: new Map([
    ['2026-11-30', 10],
    ['2026-11-25', 4],
  ]),
  scale,
  fit,
  box,
  shape: 'square',
  cell: {},
  empty: {},
  labelX: {},
  labelY: {},
  today: {},
  showToday: true,
  showTips: true,
  selectedKey: null,
  loading: false,
  format: (v) => `${v} kWh`,
  labelFallback: 10,
  ariaLabel: 'Energy',
  noDataText: 'No data',
  actAttrs: '',
  ...over,
});
const count = (s: string, re: RegExp): number => (s.match(re) ?? []).length;

test('labelBox reserves room only for labels that are shown', () => {
  expect(labelBox(frame, 10, 10, true, true).labelW).toBeGreaterThan(0);
  expect(labelBox(frame, 10, 10, true, true).headerH).toBeGreaterThan(0);
  expect(labelBox(frame, 10, 10, false, false)).toEqual({ labelW: 0, headerH: 0 });
  expect(labelPx({ font_size: 14 })).toBe(14);
  expect(labelPx({}, 12)).toBe(12);
  expect(labelPx(undefined)).toBe(10);
});

test('one rect per cell, coloured by the scale, empty cells for no data', () => {
  const svg = heatSvg(input());
  expect(count(svg, /<rect class="hm-c/g)).toBe(frame.cells.length);
  expect(count(svg, /hm-e/g)).toBe(frame.cells.length - 2);
  expect(svg).toContain('fill:#ffffff');
  expect(svg).toContain('data-tip="Mon, Nov 30, 2026\n10 kWh"');
  expect(svg).toContain('No data');
  expect(svg).toContain('role="img"');
  expect(svg).toContain('aria-label="Energy"');
});

test('loading draws empty cells without tooltips', () => {
  const svg = heatSvg(input({ loading: true }));
  expect(count(svg, /hm-e ld/g)).toBe(frame.cells.length);
  expect(svg).not.toContain('data-tip');
});

test('tooltips can be switched off', () => {
  expect(heatSvg(input({ showTips: false }))).not.toContain('data-tip');
});

test('the today ring is drawn on the cell of today, and only when asked', () => {
  expect(count(heatSvg(input()), /hm-today/g)).toBe(1);
  expect(heatSvg(input({ showToday: false }))).not.toContain('hm-today');
  expect(heatSvg(input({ today: { visible: false } }))).not.toContain('hm-today');
  expect(heatSvg(input({ today: { dash: '3 2' } }))).toContain('stroke-dasharray:3 2');
  expect(heatSvg(input({ today: { dash: '3;} x' } }))).not.toContain('stroke-dasharray');
});

test('hidden cells and empty cells are left out', () => {
  expect(count(heatSvg(input({ empty: { visible: false } })), /<rect class="hm-c/g)).toBe(2);
  expect(count(heatSvg(input({ cell: { visible: false } })), /<rect class="hm-c/g)).toBe(
    frame.cells.length - 2,
  );
});

test('the cell style sets radius, border, opacity and the shape sets the radius otherwise', () => {
  const round = heatSvg(input({ shape: 'round' }));
  expect(round).toContain(`rx="${Math.round((Math.min(fit.cellW, fit.cellH) / 2) * 10) / 10}"`);
  const styled = heatSvg(
    input({ cell: { radius: 1, border: 2, border_color: '#ff0000', opacity: 0.5 } }),
  );
  expect(styled).toContain('rx="1"');
  expect(styled).toContain('stroke:#ff0000;stroke-width:2;');
  expect(styled).toContain('opacity:0.5;');
});

test('glow only touches the strongest cells', () => {
  const svg = heatSvg(input({ cell: { glow: 50 } }));
  expect(count(svg, /drop-shadow/g)).toBe(1);
  expect(heatSvg(input())).not.toContain('drop-shadow');
});

test('the selected cell is marked', () => {
  expect(count(heatSvg(input({ selectedKey: '2026-11-30' })), / sel"/g)).toBe(1);
});

test('dynamic text is escaped', () => {
  const svg = heatSvg(input({ ariaLabel: '"><script>x</script>', format: () => '<b>1</b>' }));
  expect(svg).not.toContain('<script>');
  expect(svg).not.toContain('<b>1</b>');
});

test('labels: weekdays on the left, months on top, and each can be hidden', () => {
  const svg = heatSvg(input());
  expect(svg).toContain('>Mon<');
  expect(svg).toContain('>Nov<');
  expect(heatSvg(input({ labelY: { visible: false } }))).not.toContain('>Mon<');
  expect(heatSvg(input({ labelX: { visible: false } }))).not.toContain('>Nov<');
  expect(heatSvg(input({ labelX: { font_size: 13 } }))).toContain('font-size="13"');
});

test('cell actions go on the group of cells', () => {
  expect(heatSvg(input({ actAttrs: 'data-act="cell"' }))).toContain(
    '<g class="hm-cells" data-act="cell">',
  );
});

test('the legend shows the ends, a gradient, and the midpoint of a diverging scale', () => {
  const v = legendView(scale, (n) => `${n}u`);
  expect([v.min, v.max]).toEqual(['0u', '10u']);
  expect(v.gradient).toContain('linear-gradient');
  expect(v.mid).toBeUndefined();
  const div = legendView(
    buildScale({ kind: 'diverging', mid: 2.5, low: '#00f', high: '#f00', neutral: '#888' }, 0, 10),
    (n) => `${n}u`,
  );
  expect(div.mid).toEqual({ text: '2.5u', at: 0.25 });
  const html = legendHtml(div, 'class="hm-legend"');
  expect(html).toContain('left:25%');
  expect(html).toContain('0u');
});

test('the legend of steps and levels shows swatches', () => {
  const steps = buildScale(
    {
      kind: 'steps',
      low: 'a',
      high: 'b',
      neutral: 'n',
      steps: [
        { from: 0, color: '#111', label: 'low' },
        { from: 5, color: '#222' },
      ],
    },
    0,
    10,
  );
  const v = legendView(steps, (n) => `${n}u`);
  expect(v.gradient).toBe('');
  expect(v.swatches.map((s) => s.label)).toEqual(['low', '5u']);
  expect(v.min).toBe('');
  const html = legendHtml(v, 'class="hm-legend"');
  expect(html).toContain('hm-lg-swatches');
  expect(html).toContain('--sw:#111');
  const levels = legendView(
    buildScale(
      { kind: 'sequential', low: '#000', high: '#fff', neutral: '#888', levels: 4 },
      0,
      10,
    ),
    (n) => `${n}`,
  );
  expect(levels.swatches).toHaveLength(4);
  expect(levels.min).toBe('0');
});
