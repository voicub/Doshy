import {
  AGGREGATES,
  AXES,
  SERIES_KINDS,
} from '@/features/lovelace/domain/lovelace-chart-model.utils';
import type { Choice, FieldSpec } from '@/features/lovelace/domain/lovelace-spec.model';

// The fields of one row of the chart card's three lists (series, thresholds, annotations): the editor and the validator read them from the spec.

export const pick = (values: readonly string[]): Choice[] =>
  values.map((v) => ({ value: v, label: v.replaceAll('_', ' ') }));
export const SERIES_ROW: readonly FieldSpec[] = [
  { key: 'entity', kind: 'entity', label: 'Entity', required: true },
  { key: 'name', kind: 'text', label: 'Name', help: 'Empty: the entity name.' },
  {
    key: 'type',
    kind: 'select',
    label: 'Drawn as',
    choices: pick(SERIES_KINDS),
    help: 'Empty: the chart type. Mix bars and lines in one chart.',
  },
  {
    key: 'axis',
    kind: 'select',
    label: 'Axis',
    choices: pick(AXES),
    default: 'auto',
    help: 'auto: series with the same unit share the left axis, a second unit gets the right axis.',
  },
  { key: 'color', kind: 'color', label: 'Colour' },
  { key: 'width', kind: 'number', label: 'Line width', unit: 'px', min: 0, max: 20, step: 0.5 },
  { key: 'dash', kind: 'text', label: 'Dash pattern', help: 'For example 6 4. Empty is solid.' },
  { key: 'fill', kind: 'slider', label: 'Fill opacity', min: 0, max: 1, step: 0.05 },
  { key: 'gradient', kind: 'boolean', label: 'Fade the fill out' },
  { key: 'glow', kind: 'slider', label: 'Glow', min: 0, max: 100, step: 1 },
  { key: 'opacity', kind: 'slider', label: 'Opacity', min: 0, max: 1, step: 0.05 },
  {
    key: 'attribute',
    kind: 'text',
    label: 'Attribute',
    help: 'Chart this attribute (for example current_temperature) instead of the state. History only.',
  },
  {
    key: 'aggregate',
    kind: 'select',
    label: 'Aggregate',
    choices: pick(AGGREGATES),
    help: 'Statistics: which value of each period. History: how readings are grouped into buckets.',
  },
  {
    key: 'unit',
    kind: 'text',
    label: 'Unit',
    help: 'Convert to this unit: kW from W, kWh from Wh, F from C.',
  },
  { key: 'hidden', kind: 'boolean', label: 'Hidden at first', help: 'The legend can show it.' },
  { key: 'show_marker', kind: 'boolean', label: 'Markers on every point' },
  {
    key: 'show_min_max',
    kind: 'boolean',
    label: 'Min and max band',
    help: 'A faint band between the lowest and highest reading of each bucket.',
  },
];

export const THRESHOLD_ROW: readonly FieldSpec[] = [
  { key: 'value', kind: 'number', label: 'Value', required: true },
  { key: 'axis', kind: 'select', label: 'Axis', choices: pick(['left', 'right']), default: 'left' },
  { key: 'label', kind: 'text', label: 'Label' },
  { key: 'color', kind: 'color', label: 'Colour' },
  { key: 'dash', kind: 'text', label: 'Dash pattern' },
  { key: 'width', kind: 'number', label: 'Line width', unit: 'px', min: 0, max: 10, step: 0.5 },
  {
    key: 'zone',
    kind: 'select',
    label: 'Shade',
    choices: pick(['none', 'above', 'below']),
    default: 'none',
    help: 'Shade the area above or below the line.',
  },
  { key: 'zone_color', kind: 'color', label: 'Shade colour' },
  { key: 'zone_opacity', kind: 'slider', label: 'Shade opacity', min: 0, max: 1, step: 0.05 },
];

export const ANNOTATION_ROW: readonly FieldSpec[] = [
  {
    key: 'time',
    kind: 'text',
    label: 'Time',
    help: 'An ISO time (2026-03-01T08:00), or relative to now: -6h, -30m, -2d.',
  },
  {
    key: 'value',
    kind: 'number',
    label: 'Value',
    help: 'With a time: a dot at this value. Alone: a label at this value.',
  },
  { key: 'axis', kind: 'select', label: 'Axis', choices: pick(['left', 'right']), default: 'left' },
  { key: 'text', kind: 'text', label: 'Text' },
  { key: 'color', kind: 'color', label: 'Colour' },
  { key: 'dash', kind: 'text', label: 'Dash pattern' },
];
