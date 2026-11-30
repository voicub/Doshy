import { expect, test } from 'vitest';
import { CHART_SPEC } from '@/features/lovelace/domain/doshy-chart.spec';
import {
  planAnnotations,
  planSeries,
  planThresholds,
} from '@/features/lovelace/domain/lovelace-chart-model.utils';
import { buildScene } from '@/features/lovelace/domain/lovelace-chart-scene.utils';
import type {
  SceneInput,
  SceneSeries,
} from '@/features/lovelace/domain/lovelace-chart-scene.model';
import { assignAxes } from '@/features/lovelace/domain/lovelace-chart-units.utils';
import { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import type { HassStates } from '@/features/lovelace/domain/lovelace-hass.model';
import {
  legendHtml,
  notesHtml,
  periodsHtml,
} from '@/features/lovelace/presentation/chart-legend.utils';
import {
  renderChart,
  type RenderOptions,
} from '@/features/lovelace/presentation/chart-render.utils';
import {
  PALETTE,
  fillOf,
  seriesColor,
  seriesStyle,
  strokeStyle,
  textStyle,
} from '@/features/lovelace/presentation/chart-style.utils';
import { ent, statesOf } from '@test/support/lovelace-fixtures';

const HOUR = 3_600_000;
const T0 = Date.parse('2026-03-01T00:00:00Z');
const STATES: HassStates = statesOf(
  ent('sensor.a', '20', { unit_of_measurement: '°C', friendly_name: 'A' }),
  ent('sensor.b', '1500', { unit_of_measurement: 'W' }),
);

const ctxOf = (cfg: Record<string, unknown>): CardContext =>
  new CardContext({ type: 'custom:doshy-chart', ...cfg }, STATES, CHART_SPEC, {
    stateIcon: false,
    jinja: new Map(),
    wanted: new Map(),
  });

function render(
  cfg: Record<string, unknown>,
  over: Partial<RenderOptions> = {},
  scene: Partial<SceneInput> = {},
): string {
  const ctx = ctxOf(cfg);
  const plans = planSeries(cfg).series;
  const series: SceneSeries[] = plans.map((p, i) => ({
    ...p,
    label: p.name ?? `S${i}`,
    color: seriesColor(ctx, p),
    data: {
      points: Array.from({ length: 12 }, (_, k) => ({
        t: T0 + k * 2 * HOUR,
        v: 10 + ((k * 7 + i * 3) % 11),
      })),
      unit: i === 0 ? '°C' : 'W',
      min: undefined,
      max: undefined,
    },
  }));
  const sc = buildScene({
    size: { w: 400, h: 240 },
    series,
    hidden: new Set(),
    axes: assignAxes(series.map((s) => ({ key: s.key, axis: s.axis, unit: s.data.unit }))),
    window: { from: T0, to: T0 + 22 * HOUR },
    bucketMs: HOUR,
    stacked: false,
    thresholds: planThresholds(cfg.thresholds),
    annotations: planAnnotations(cfg.annotations, T0 + 22 * HOUR),
    opts: {
      downsample: 'lttb',
      splitGaps: true,
      markers: 'last',
      valueLabels: 'none',
      showAxes: true,
      font: 11,
    },
    ...scene,
  });
  return renderChart(ctx, sc, {
    grid: true,
    gridVertical: false,
    axes: true,
    font: 11,
    animate: true,
    animated: true,
    compare: false,
    label: 'Chart A',
    key: 'k',
    ...over,
  });
}

const count = (html: string, re: RegExp): number => (html.match(re) ?? []).length;

test('an area series draws a gradient fill, a line that draws in, a last marker, a grid and tick labels', () => {
  const html = render({ series: [{ entity: 'sensor.a', type: 'area' }] });
  expect(html.startsWith('<svg class="ch-svg"')).toBe(true);
  expect(html).toContain('aria-label="Chart A"');
  expect(html).toContain('data-key="k"');
  expect(count(html, /<linearGradient/g)).toBe(1);
  expect(html).toContain('class="ch-area ch-fade"');
  expect(html).toContain('class="ch-line ch-draw" pathLength="1"');
  expect(html).toContain('class="ch-halo');
  expect(html).toContain('class="ch-last"');
  expect(html).toContain('class="ch-grid"');
  expect(count(html, /class="ch-t"/g)).toBeGreaterThan(5);
  expect(html).toContain('class="ch-t ch-unit"');
});

test('animate off writes no draw-in classes; a dashed line never draws in', () => {
  const still = render({ series: [{ entity: 'sensor.a', type: 'area' }] }, { animate: false });
  expect(still).not.toContain('ch-draw');
  expect(still).not.toContain('ch-fade');
  const dashed = render({ series: [{ entity: 'sensor.a', type: 'line', dash: '4 3' }] });
  expect(dashed).not.toContain('ch-draw');
  expect(dashed).toContain('stroke-dasharray:4 3');
});

test('glow only at the full tier', () => {
  const cfg = { series: [{ entity: 'sensor.a', type: 'line', glow: 40 }] };
  expect(render(cfg, { animated: true })).toContain('drop-shadow');
  expect(render(cfg, { animated: false })).not.toContain('drop-shadow');
});

test('bars are one path per series inside a growing group, with a gradient', () => {
  const html = render({ series: [{ entity: 'sensor.a', type: 'bar' }] });
  expect(count(html, /class="ch-bar"/g)).toBe(1);
  expect(html).toContain('class="ch-grow"');
  expect(html).toContain('fill:url(#cb0)');
  expect(
    render({ series: [{ entity: 'sensor.a', type: 'bar' }] }, { animate: false }),
  ).not.toContain('ch-grow');
});

test('a flat gradient: false fill uses the colour with its opacity', () => {
  const html = render({
    series: [{ entity: 'sensor.a', type: 'area', gradient: false, color: '#ff0000', fill: 0.3 }],
  });
  expect(html).toContain('fill:#ff0000;fill-opacity:0.3');
});

test('scatter is one path of dots', () => {
  const html = render({ series: [{ entity: 'sensor.a', type: 'scatter' }] });
  expect(count(html, /class="ch-dots"/g)).toBe(1);
  expect(html).not.toContain('class="ch-line');
});

test('thresholds, zones and annotations are drawn with their labels, escaped', () => {
  const html = render({
    series: [{ entity: 'sensor.a', type: 'line' }],
    thresholds: [{ value: 15, label: 'Too <hot>', color: '#f00', zone: 'above' }],
    annotations: [
      { time: '-6h', text: 'Window "open"' },
      { time: '-12h', value: 14, text: 'Dot' },
      { value: 12, text: 'Level' },
    ],
  });
  expect(html).toContain('class="ch-zone"');
  expect(html).toContain('class="ch-th"');
  expect(html).toContain('Too &lt;hot&gt;');
  expect(html).not.toContain('Too <hot>');
  expect(html).toContain('Window &quot;open&quot;');
  expect(count(html, /class="ch-an"/g)).toBe(2);
  expect(html).toContain('class="ch-an-dot"');
});

test('compare draws the previous period dashed under the series', () => {
  const cfg = { series: [{ entity: 'sensor.a', type: 'line' }] };
  const ctx = ctxOf(cfg);
  const p = planSeries(cfg).series[0];
  const pts = Array.from({ length: 6 }, (_, k) => ({ t: T0 + k * 4 * HOUR, v: 10 + k }));
  const sc = buildScene({
    size: { w: 400, h: 240 },
    series: [
      {
        ...p,
        label: 'A',
        color: '#0af',
        data: { points: pts, unit: '' },
        prev: pts.map((q) => ({ t: q.t, v: q.v + 3 })),
      },
    ],
    hidden: new Set(),
    axes: assignAxes([{ key: '0', axis: 'auto', unit: '' }]),
    window: { from: T0, to: T0 + 22 * HOUR },
    bucketMs: HOUR,
    stacked: false,
    thresholds: [],
    annotations: [],
    opts: {
      downsample: 'lttb',
      splitGaps: true,
      markers: 'last',
      valueLabels: 'none',
      showAxes: true,
      font: 11,
    },
  });
  const on = renderChart(ctx, sc, {
    grid: true,
    gridVertical: false,
    axes: true,
    font: 11,
    animate: true,
    animated: true,
    compare: true,
    label: 'x',
    key: 'k',
  });
  const off = renderChart(ctx, sc, {
    grid: true,
    gridVertical: false,
    axes: true,
    font: 11,
    animate: true,
    animated: true,
    compare: false,
    label: 'x',
    key: 'k',
  });
  expect(on).toContain('class="ch-prev"');
  expect(off).not.toContain('ch-prev');
});

test('every element can be hidden on its own', () => {
  const base = {
    series: [{ entity: 'sensor.a', type: 'area' }],
    thresholds: [{ value: 15, label: 'T' }],
  };
  const hide = (id: string) => render({ ...base, elements: { [id]: { visible: false } } });
  expect(hide('grid')).not.toContain('class="ch-grid"');
  expect(hide('threshold')).not.toContain('class="ch-th"');
  expect(hide('line')).not.toContain('class="ch-line');
  expect(hide('area')).not.toContain('class="ch-area');
  expect(hide('marker')).not.toContain('ch-last');
  const noX = hide('axis_x');
  expect(count(noX, /class="ch-t"/g)).toBeLessThan(count(render(base), /class="ch-t"/g));
  expect(hide('axis_y')).not.toContain('ch-unit');
});

test('element styles reach the series: line width, colour, area opacity, marker size, grid dash', () => {
  const html = render({
    series: [{ entity: 'sensor.a', type: 'area' }],
    elements: {
      line: { width: 5, color: '#123456' },
      area: { fill: 0.7 },
      marker: { size: 12 },
      grid: { dash: '2 6' },
    },
  });
  expect(html).toContain('stroke-width:5');
  expect(html).toContain('--dc-c:#123456');
  expect(html).toContain('stop-opacity:0.7');
  expect(html).toContain('stroke-dasharray:2 6');
  expect(html).toContain('r="19.2"');
  expect(html).toContain('r="6.5"');
});

test('a series row beats the element, and a rule recolours by the series entity state', () => {
  const ruled = ctxOf({
    series: [{ entity: 'sensor.b' }],
    rules: [{ operator: '>', value: 1000, element: 'line', style: { color: '#ff5555' } }],
  });
  const plan = planSeries({ series: [{ entity: 'sensor.b' }] }).series[0];
  expect(seriesColor(ruled, plan)).toBe('#ff5555');
  const own = planSeries({ series: [{ entity: 'sensor.b', color: '#00ff00' }] }).series[0];
  expect(seriesColor(ruled, own)).toBe('#00ff00');
  expect(seriesStyle(ruled, 'line', { ...plan, width: 9 }).width).toBe(9);
  expect(seriesStyle(ruled, 'line', plan).width).toBe(2);
});

test('seriesColor falls back to the palette by index, the Look accents first', () => {
  const ctx = ctxOf({});
  const plans = planSeries({
    series: Array.from({ length: 12 }, (_, i) => ({ entity: `sensor.s${i}` })),
  }).series;
  expect(plans.map((p) => seriesColor(ctx, p))).toEqual([...PALETTE]);
  expect(PALETTE[0]).toBe('var(--ml-accent)');
  expect(PALETTE[1]).toBe('var(--ml-accent2)');
  expect(new Set(PALETTE).size).toBe(12);
});

test('fillOf and strokeStyle read element and row, gradient_to wins over fade', () => {
  const ctx = ctxOf({
    elements: { area: { gradient_to: '#abcdef', fill: 0.5 }, bar: { radius: 6 } },
  });
  const plan = planSeries({ series: [{ entity: 'sensor.a' }] }).series[0];
  expect(fillOf(ctx, 'area', plan, '#111')).toEqual({
    opacity: 0.5,
    gradient: true,
    to: '#abcdef',
    color: '#111',
  });
  expect(fillOf(ctx, 'bar', plan, '#111').opacity).toBe(0.9);
  expect(strokeStyle(ctx, plan, '#111', true).dashed).toBe(false);
  expect(strokeStyle(ctx, { ...plan, dash: '3 3' }, '#111', true).dashed).toBe(true);
  expect(strokeStyle(ctx, plan, '#111', true).style).toContain('--dc-c:#111');
});

test('textStyle puts an axis over the shared labels style and hides on either', () => {
  const ctx = ctxOf({ elements: { labels: { font_size: 13 }, axis_y: { color: '#ff0000' } } });
  expect(textStyle(ctx, 'axis_y')).toContain('font-size:13px');
  expect(textStyle(ctx, 'axis_y')).toContain('--dc-c:#ff0000');
  expect(textStyle(ctxOf({ elements: { labels: { visible: false } } }), 'axis_x')).toContain(
    'display:none',
  );
  expect(textStyle(ctxOf({}), 'axis_x')).not.toContain('display:none');
});

test('period chips mark the selected one, add a reset chip while zoomed, escape nothing they should not', () => {
  const ctx = ctxOf({});
  const html = periodsHtml(ctx, ['hour', 'day', 'week'], 'day', false);
  expect(count(html, /data-period=/g)).toBe(3);
  expect(html).toContain('data-period="day" aria-pressed="true"');
  expect(html).toContain('data-period="hour" aria-pressed="false"');
  expect(html).not.toContain('data-zoom');
  expect(periodsHtml(ctx, ['hour', 'day'], 'day', true)).toContain('data-zoom="reset"');
  expect(periodsHtml(ctx, ['day'], 'day', false)).toBe('');
  expect(
    periodsHtml(ctxOf({ elements: { period: { visible: false } } }), ['hour', 'day'], 'day', false),
  ).toBe('');
});

test('the legend lists each series with value, marks hidden ones and escapes names', () => {
  const ctx = ctxOf({});
  const html = legendHtml(ctx, [
    { key: '0', label: 'A <b>', color: 'var(--ml-accent)', bar: false, value: '21 °C', off: false },
    { key: '1', label: 'B', color: '#f00', bar: true, value: '', off: true },
  ]);
  expect(html).toContain('A &lt;b&gt;');
  expect(html).toContain('data-ser="0" aria-pressed="true"');
  expect(html).toContain('data-ser="1" aria-pressed="false"');
  expect(html).toContain('ch-lg off');
  expect(html).toContain('ch-sw bar');
  expect(count(html, /ch-lg-val/g)).toBe(1);
  expect(legendHtml(ctx, [])).toBe('');
  expect(
    legendHtml(ctxOf({ elements: { legend: { visible: false } } }), [
      { key: '0', label: 'A', color: '#f00', bar: false, value: '', off: false },
    ]),
  ).toBe('');
});

test('notes are escaped lines', () => {
  expect(notesHtml([])).toBe('');
  expect(notesHtml(['a < b', 'c'])).toBe(
    '<div class="ch-notes"><div>a &lt; b</div><div>c</div></div>',
  );
});
