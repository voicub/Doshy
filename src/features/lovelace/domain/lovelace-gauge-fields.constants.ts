import { CONVERSIONS } from '@/features/lovelace/domain/lovelace-gauge-value.utils';
import type { Choice, FieldSpec } from '@/features/lovelace/domain/lovelace-spec.model';

// Field groups the stat, sparkline and histogram cards share: how the number is read, the period of the history, and thresholds.

export const pick = (values: readonly string[]): Choice[] =>
  values.map((v) => ({ value: v, label: v }));

export const PERIOD_CHOICES = ['hour', 'day', 'week', 'month'] as const;
export type CardPeriod = (typeof PERIOD_CHOICES)[number];

/** How the number is read from the entity: attribute, template, unit conversion, unit and decimals. */
export const READ_FIELDS: readonly FieldSpec[] = [
  {
    key: 'attribute',
    kind: 'text',
    label: 'Attribute',
    help: 'Read this attribute instead of the state. The history graph still follows the state.',
  },
  {
    key: 'value',
    kind: 'text',
    label: 'Value template',
    help: 'A template that gives the number: {{ states("sensor.a") | float / 10 }}. Overrides the state and the attribute for the number shown.',
  },
  {
    key: 'convert',
    kind: 'select',
    label: 'Convert the unit',
    choices: pick(CONVERSIONS),
    default: 'none',
    help: 'W to kW, Celsius to Fahrenheit and others. Applies to the history too.',
  },
  { key: 'scale', kind: 'number', label: 'Multiply by' },
  { key: 'offset', kind: 'number', label: 'Add' },
  { key: 'unit', kind: 'text', label: 'Unit', help: 'Replaces the entity unit.' },
  { key: 'decimals', kind: 'number', label: 'Decimals', min: 0, max: 6, help: 'Empty: automatic.' },
];

export const PERIOD_FIELDS: readonly FieldSpec[] = [
  { key: 'period', kind: 'select', label: 'Period', choices: pick(PERIOD_CHOICES), default: 'day' },
  {
    key: 'source',
    kind: 'select',
    label: 'Data source',
    choices: pick(['auto', 'history', 'statistics']),
    default: 'auto',
    help: 'auto: the history for an hour or a day, long term statistics for a week or a month (lighter).',
  },
];

export const THRESHOLD_ITEM: readonly FieldSpec[] = [
  { key: 'value', kind: 'number', label: 'From this value', required: true },
  { key: 'color', kind: 'color', label: 'Colour' },
  { key: 'icon', kind: 'icon', label: 'Icon' },
];

export const THRESHOLD_TARGETS = ['value', 'icon', 'graph', 'delta'] as const;
