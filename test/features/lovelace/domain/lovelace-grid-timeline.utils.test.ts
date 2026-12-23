import { expect, test } from 'vitest';
import { TIMELINE_SPEC } from '@/features/lovelace/domain/doshy-timeline.spec';
import {
  LEFT_LABELS_FROM_PX,
  MAX_LANES,
  labelsOnTop,
  parseLanes,
  timelineSettings,
} from '@/features/lovelace/domain/lovelace-grid-timeline-config.utils';
import {
  HATCH_DEFS,
  MAX_LEGEND,
  axisMarkup,
  legendMarkup,
  overlayMarkup,
  timeAxis,
  trackMarkup,
  type TrackInput,
} from '@/features/lovelace/domain/lovelace-grid-timeline-svg.utils';
import { stubConfig, validateConfig } from '@/features/lovelace/domain/lovelace-schema.utils';
import { ent, statesOf } from '@test/support/lovelace-fixtures';

const NOW = new Date(2026, 10, 30, 12).getTime();
const HOUR = 3_600_000;

test('parseLanes takes ids and rows, drops junk and repeats', () => {
  const lanes = parseLanes([
    'binary_sensor.door',
    {
      entity: 'person.anna',
      name: 'Anna',
      icon: 'mdi:account',
      state_colors: { home: '#0f0' },
      state_labels: { home: 'In', bad: 3, empty: '' },
    },
    'binary_sensor.door',
    'not an entity',
    { name: 'no entity' },
    { entity: 'Bad.Id' },
    42,
    null,
  ]);
  expect(lanes).toEqual([
    {
      entity: 'binary_sensor.door',
      name: undefined,
      icon: undefined,
      stateColors: undefined,
      stateLabels: undefined,
    },
    {
      entity: 'person.anna',
      name: 'Anna',
      icon: 'mdi:account',
      stateColors: { home: '#0f0' },
      stateLabels: { home: 'In' },
    },
  ]);
  expect(parseLanes(undefined)).toEqual([]);
  expect(parseLanes('light.a')).toEqual([]);
});

test('parseLanes caps the number of lanes', () => {
  const many = Array.from({ length: 60 }, (_, i) => `light.l${i}`);
  expect(parseLanes(many)).toHaveLength(MAX_LANES);
});

test('timelineSettings defaults and clamps', () => {
  const d = timelineSettings({});
  expect(d).toEqual({
    period: 'day',
    periodMs: 24 * HOUR,
    zoom: true,
    laneH: 28,
    gap: 8,
    radius: 8,
    rounded: true,
    labelPosition: 'auto',
    labelW: 120,
    mergeBelow: 0,
    showState: false,
    showLegend: true,
  });
  expect(timelineSettings({ period: 'week' }).periodMs).toBe(7 * 24 * HOUR);
  expect(timelineSettings({ period: 'year' }).period).toBe('day');
  expect(timelineSettings({ lane_height: 2 }).laneH).toBe(10);
  expect(timelineSettings({ lane_height: 12, lane_radius: 99 }).radius).toBe(6);
  expect(timelineSettings({ merge_below: 90 }).mergeBelow).toBe(90_000);
  expect(
    timelineSettings({
      zoom: false,
      show_legend: false,
      show_state: true,
      rounded_segments: false,
    }),
  ).toMatchObject({ zoom: false, showLegend: false, showState: true, rounded: false });
  expect(timelineSettings({ label_position: 'left', label_width: 9999 })).toMatchObject({
    labelPosition: 'left',
    labelW: 320,
  });
  expect(timelineSettings({ lane_gap: Number.NaN }).gap).toBe(8);
});

test('labels go on top of narrow cards in auto', () => {
  expect(labelsOnTop('auto', 390)).toBe(true);
  expect(labelsOnTop('auto', LEFT_LABELS_FROM_PX)).toBe(false);
  expect(labelsOnTop('left', 300)).toBe(false);
  expect(labelsOnTop('top', 1400)).toBe(true);
});

test('the spec validates, explains, and stubs', () => {
  expect(
    validateConfig(TIMELINE_SPEC, {
      type: 'custom:doshy-timeline',
      entities: [
        { entity: 'light.a' },
        { entity: 'person.b', name: 'B', state_colors: { home: 'red' } },
      ],
    }),
  ).toEqual([]);
  expect(validateConfig(TIMELINE_SPEC, { type: 'custom:doshy-timeline' }).join(' ')).toContain(
    '"entities" is required',
  );
  expect(
    validateConfig(TIMELINE_SPEC, {
      type: 'custom:doshy-timeline',
      entities: [{ entity: 'light.a' }],
      period: 'year',
    }).join(' '),
  ).toContain('"period" must be one of: hour, 6h, day, week');
  expect(
    validateConfig(TIMELINE_SPEC, {
      type: 'custom:doshy-timeline',
      entities: [{ entity: 'light.a' }],
      label_position: 'middle',
    }).join(' '),
  ).toContain('"label_position"');
  const stub = stubConfig(TIMELINE_SPEC, {
    states: statesOf(ent('person.a', 'home'), ent('light.b', 'on')),
  });
  expect(JSON.stringify(stub.entities)).toContain('person.a');
});

test('timeAxis ticks stay inside the window with percents and labels', () => {
  const win = { from: NOW - 24 * HOUR, to: NOW };
  const ticks = timeAxis(win, 360, 'en-US');
  expect(ticks.length).toBeGreaterThanOrEqual(3);
  for (const t of ticks) {
    expect(t.pct).toBeGreaterThanOrEqual(0);
    expect(t.pct).toBeLessThanOrEqual(100);
    expect(t.t).toBeGreaterThanOrEqual(win.from);
    expect(t.t).toBeLessThanOrEqual(win.to);
    expect(t.label).toMatch(/^\d\d:\d\d$/);
  }
  expect(timeAxis(win, 1400, 'en-US').length).toBeGreaterThan(ticks.length);
  const week = timeAxis({ from: NOW - 7 * 24 * HOUR, to: NOW }, 360, 'en-US');
  expect(week[0].label).toMatch(/^(\d+ [A-Z][a-z]{2}|[A-Z][a-z]{2} \d+)$/);
  expect(timeAxis({ from: NOW, to: NOW }, 360)).toEqual([]);
});

test('timeAxis drops labels that would touch in a narrow plot', () => {
  const week = timeAxis({ from: NOW - 7 * 24 * HOUR, to: NOW }, 90, 'en-US');
  const px = week.map((t) => ({ x: (t.pct / 100) * 90, w: t.label.length * 6.6 }));
  expect(week.length).toBeGreaterThanOrEqual(1);
  for (let i = 1; i < px.length; i++) expect(px[i].x - px[i].w / 2).toBeGreaterThan(px[i - 1].x);
});

const track = (over: Partial<TrackInput> = {}): TrackInput => ({
  rects: [
    { seg: { start: 0, end: 600_000, state: 'on' }, x: 0, w: 60 },
    { seg: { start: 600_000, end: 1_000_000, state: 'unavailable' }, x: 60, w: 40 },
  ],
  laneH: 28,
  radius: 6,
  widthPx: 300,
  paint: (s) =>
    s === 'unavailable' ? { fill: 'N', hatched: true } : { fill: '#00ff00', hatched: false },
  stateLabel: (s) => s.toUpperCase(),
  tip: (_seg, label) => `${label}\ntip`,
  style: {},
  showTips: true,
  ...over,
});

test('trackMarkup: a rect per segment in percents, hatched ones use the pattern', () => {
  const svg = trackMarkup(track());
  expect(svg.match(/<rect /g)).toHaveLength(2);
  expect(svg).toContain('x="0%"');
  expect(svg).toContain('width="60%"');
  expect(svg).toContain('x="60%"');
  expect(svg).toContain('fill:#00ff00');
  expect(svg).toContain('fill:url(#tl-hatch)');
  expect(svg).toContain('data-tip="ON\ntip"');
  expect(svg).toContain('rx="6"');
  expect(HATCH_DEFS).toContain('id="tl-hatch"');
});

test('trackMarkup: style options and escaping', () => {
  expect(trackMarkup(track({ showTips: false }))).not.toContain('data-tip');
  expect(trackMarkup(track({ style: { visible: false } }))).toBe('');
  const styled = trackMarkup(
    track({ style: { opacity: 0.5, border: 1, border_color: '#fff', glow: 50 } }),
  );
  expect(styled).toContain('opacity:0.5;');
  expect(styled).toContain('stroke:#fff;stroke-width:1;');
  expect(styled.match(/drop-shadow/g)).toHaveLength(1);
  expect(trackMarkup(track({ stateLabel: () => '"><x>', tip: () => '"><x>' }))).not.toContain(
    '<x>',
  );
});

test('trackMarkup widens a sliver so it is still seen', () => {
  const svg = trackMarkup(
    track({ rects: [{ seg: { start: 0, end: 1, state: 'on' }, x: 50, w: 0.1 }] }),
  );
  expect(svg).toContain('stroke:#00ff00;stroke-width:1.2;');
});

test('overlayMarkup draws grid lines at the ticks and the now marker', () => {
  const ticks = [
    { t: 1, pct: 25, label: 'a' },
    { t: 2, pct: 75, label: 'b' },
  ];
  const o = overlayMarkup({ ticks, nowPct: 100, grid: {}, now: {}, nowAnim: 'anim-pulse' });
  expect(o.match(/class="tl-g"/g)).toHaveLength(2);
  expect(o).toContain('x1="25%"');
  expect(o).toContain('tl-now anim-pulse');
  expect(o).toContain('cx="100%"');
  expect(overlayMarkup({ ticks, nowPct: null, grid: {}, now: {}, nowAnim: '' })).not.toContain(
    'tl-now',
  );
  expect(
    overlayMarkup({
      ticks,
      nowPct: 50,
      grid: { visible: false },
      now: { visible: false },
      nowAnim: '',
    }),
  ).toBe('');
});

test('axisMarkup leans the end labels inwards', () => {
  const m = axisMarkup(
    [
      { t: 1, pct: 1, label: 'first' },
      { t: 2, pct: 50, label: 'mid' },
      { t: 3, pct: 99, label: 'last' },
    ],
    {},
  );
  expect(m).toContain('text-anchor="start"');
  expect(m).toContain('text-anchor="middle"');
  expect(m).toContain('text-anchor="end"');
  expect(axisMarkup([{ t: 1, pct: 50, label: 'x' }], { visible: false })).toBe('');
});

test('legendMarkup lists states, hatches unavailable, and counts the rest', () => {
  const items = Array.from({ length: 13 }, (_, i) => ({
    label: `S${i}`,
    paint: { fill: '#123456', hatched: i === 0 },
  }));
  const html = legendMarkup(items, 'class="tl-legend"');
  expect(html.match(/class="tl-lg"/g)).toHaveLength(MAX_LEGEND);
  expect(html).toContain('+3');
  expect(html).toContain('class="ha"');
  expect(legendMarkup([], 'class="x"')).toBe('');
  expect(
    legendMarkup([{ label: '<b>', paint: { fill: '#000', hatched: false } }], 'class="x"'),
  ).not.toContain('<b>');
});
