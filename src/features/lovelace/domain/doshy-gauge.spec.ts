import { makeSpec } from '@/features/lovelace/domain/lovelace-common.spec';
import {
  COLOR_MODES,
  EXTREMES,
  GAUGE_STYLES,
} from '@/features/lovelace/domain/lovelace-gauge-options.constants';
import { CONVERSIONS } from '@/features/lovelace/domain/lovelace-gauge-value.utils';
import { ZONE_PRESET_NAMES } from '@/features/lovelace/domain/lovelace-gauge-zones.utils';
import type { Choice, FieldSpec } from '@/features/lovelace/domain/lovelace-spec.model';

const pick = (values: readonly string[]): Choice[] => values.map((v) => ({ value: v, label: v }));

const ZONE_ITEM: readonly FieldSpec[] = [
  { key: 'from', kind: 'number', label: 'From' },
  { key: 'to', kind: 'number', label: 'To' },
  { key: 'color', kind: 'color', label: 'Colour', help: 'Any CSS colour or a theme variable.' },
];
const RING_ITEM: readonly FieldSpec[] = [
  { key: 'entity', kind: 'entity', label: 'Entity', required: true },
  { key: 'name', kind: 'text', label: 'Name' },
  { key: 'icon', kind: 'icon', label: 'Icon' },
  { key: 'color', kind: 'color', label: 'Colour' },
  { key: 'min', kind: 'number', label: 'Minimum' },
  { key: 'max', kind: 'number', label: 'Maximum' },
  { key: 'unit', kind: 'text', label: 'Unit' },
  { key: 'decimals', kind: 'number', label: 'Decimals', min: 0, max: 6 },
];
const MARKER_ITEM: readonly FieldSpec[] = [
  { key: 'value', kind: 'number', label: 'Value', required: true },
  { key: 'label', kind: 'text', label: 'Label' },
  { key: 'color', kind: 'color', label: 'Colour' },
];
const MAP_ITEM: readonly FieldSpec[] = [
  { key: 'state', kind: 'text', label: 'State', required: true },
  { key: 'value', kind: 'number', label: 'Position on the gauge', required: true },
  { key: 'label', kind: 'text', label: 'Text to show' },
];

const linear = { key: 'style', equals: 'linear' } as const;
const SVG = ['line', 'anim', 'visibility'] as const;

/** doshy-gauge: radial, speedometer, half, linear, rings, thermometer and tank gauges with zones, markers, a needle and a count-up value. Every part styles on its own. */
export const GAUGE_SPEC = makeSpec({
  type: 'doshy-gauge',
  name: 'Doshy Gauge',
  description:
    'A gauge for any number: radial, speedometer, half, linear bar, activity rings, thermometer or liquid tank, with colour zones, markers, a needle and a count-up value.',
  icon: 'mdi:gauge',
  fields: [
    {
      key: 'entity',
      kind: 'entity',
      label: 'Entity',
      domains: ['sensor', 'input_number', 'number', 'climate', 'light', 'cover', 'fan'],
    },
    {
      key: 'style',
      kind: 'select',
      label: 'Gauge style',
      choices: pick(GAUGE_STYLES),
      default: 'radial',
    },
    {
      key: 'min',
      kind: 'number',
      label: 'Minimum',
      help: 'Empty: the entity min attribute, else 0.',
    },
    {
      key: 'max',
      kind: 'number',
      label: 'Maximum',
      help: 'Empty: the entity max attribute, else 100.',
    },
    {
      key: 'attribute',
      kind: 'text',
      label: 'Attribute',
      help: 'Read this attribute instead of the state (brightness, current_temperature, battery_level).',
    },
    {
      key: 'value',
      kind: 'text',
      label: 'Value template',
      help: 'A template that gives the number, for computed values: {{ states("sensor.a") | float / 10 }}. Overrides the state and the attribute.',
    },
    {
      key: 'value_map',
      kind: 'list',
      label: 'Text states to numbers',
      itemLabel: 'State',
      item: MAP_ITEM,
      help: 'For entities whose state is a word (low, medium, high): where each word sits on the gauge.',
    },
    {
      key: 'convert',
      kind: 'select',
      label: 'Convert the unit',
      choices: pick(CONVERSIONS),
      default: 'none',
      help: 'W to kW, Celsius to Fahrenheit, fraction to percent and others. Set min and max in the converted unit.',
    },
    { key: 'scale', kind: 'number', label: 'Multiply by', help: 'Applied after the conversion.' },
    { key: 'offset', kind: 'number', label: 'Add', help: 'Applied after the multiplication.' },
    { key: 'unit', kind: 'text', label: 'Unit', help: 'Replaces the entity unit.' },
    {
      key: 'decimals',
      kind: 'number',
      label: 'Decimals',
      min: 0,
      max: 6,
      help: 'Empty: automatic.',
    },
    {
      key: 'color_mode',
      kind: 'select',
      label: 'Colour of the value arc',
      choices: pick(COLOR_MODES),
      default: 'solid',
      help: 'solid: the arc element colour. zone: the colour of the zone the value is in. segments: zones drawn on the track. gradient: a gradient through the zone colours.',
    },
    {
      key: 'zones',
      kind: 'list',
      label: 'Colour zones',
      itemLabel: 'Zone',
      item: ZONE_ITEM,
      help: 'Segments of the range with a colour each. A missing From is the end of the previous zone, a missing To the start of the next.',
    },
    {
      key: 'zone_preset',
      kind: 'select',
      label: 'Zone preset',
      choices: pick(['none', ...ZONE_PRESET_NAMES]),
      default: 'none',
      help: 'Used when there are no zones.',
    },
    { key: 'target', kind: 'number', label: 'Target', help: 'A marker at this value.' },
    { key: 'markers', kind: 'list', label: 'More markers', itemLabel: 'Marker', item: MARKER_ITEM },
    {
      key: 'extremes',
      kind: 'select',
      label: 'Show the lowest and highest value of',
      choices: pick(EXTREMES),
      default: 'none',
      help: 'Markers for the extremes of the last day, week or month (reads the history).',
    },
    {
      key: 'rings',
      kind: 'list',
      label: 'Rings',
      itemLabel: 'Ring',
      item: RING_ITEM,
      when: { key: 'style', equals: 'rings' },
      help: 'Rings style: one to four rings, outermost first.',
    },
    {
      key: 'orientation',
      kind: 'select',
      label: 'Direction',
      choices: pick(['horizontal', 'vertical']),
      default: 'horizontal',
      when: linear,
    },
    {
      key: 'needle',
      kind: 'boolean',
      label: 'Needle',
      help: 'Default: on for the speedometer, off for the others with an arc.',
    },
    {
      key: 'show_ticks',
      kind: 'boolean',
      label: 'Ticks',
      help: 'Default: on for the speedometer, linear, thermometer and tank.',
    },
    { key: 'show_tick_labels', kind: 'boolean', label: 'Tick numbers', default: false },
    { key: 'tick_count', kind: 'number', label: 'Big ticks', min: 2, max: 20, default: 5 },
    {
      key: 'minor_ticks',
      kind: 'number',
      label: 'Small ticks between',
      min: 0,
      max: 9,
      default: 4,
    },
    { key: 'show_value', kind: 'boolean', label: 'Show the value', default: true },
    { key: 'show_label', kind: 'boolean', label: 'Show the label', default: true },
    { key: 'show_limits', kind: 'boolean', label: 'Show the minimum and maximum', default: false },
    {
      key: 'label',
      kind: 'text',
      label: 'Label',
      help: 'Under the value. Empty: the entity name.',
    },
    {
      key: 'secondary',
      kind: 'text',
      label: 'Second line',
      help: 'A template: {{ attr.battery_level }}% battery',
    },
    { key: 'rounded', kind: 'boolean', label: 'Rounded caps', default: true },
    {
      key: 'thickness',
      kind: 'number',
      label: 'Thickness',
      min: 2,
      max: 60,
      help: 'In gauge units (the gauge is 200 wide). Empty: automatic for the style.',
    },
    { key: 'animate_value', kind: 'boolean', label: 'Count up the number', default: true },
  ],
  elements: [
    { id: 'track', label: 'Track', groups: ['line', 'visibility'] },
    { id: 'arc', label: 'Value arc, bar or ring', groups: [...SVG] },
    { id: 'zone', label: 'Zone segments', groups: ['line', 'visibility'] },
    { id: 'ticks', label: 'Ticks', groups: ['line', 'visibility'] },
    { id: 'tick_labels', label: 'Tick numbers', groups: ['text', 'visibility'] },
    { id: 'needle', label: 'Needle', groups: ['area', 'anim', 'visibility'] },
    { id: 'hub', label: 'Needle hub', groups: ['area', 'line', 'visibility'] },
    { id: 'value', label: 'Value', groups: ['text', 'anim', 'visibility', 'actions'] },
    { id: 'unit', label: 'Unit', groups: ['text', 'visibility'] },
    { id: 'label', label: 'Label', groups: ['text', 'visibility'] },
    { id: 'secondary', label: 'Second line', groups: ['text', 'visibility'] },
    { id: 'limits', label: 'Minimum and maximum', groups: ['text', 'visibility'] },
    { id: 'target', label: 'Target marker', groups: ['line', 'anim', 'visibility'] },
    { id: 'marker', label: 'Other markers and extremes', groups: ['line', 'text', 'visibility'] },
    { id: 'ring', label: 'Rings (rings style)', groups: ['line', 'anim', 'visibility', 'actions'] },
    { id: 'wave', label: 'Liquid and mercury', groups: ['area', 'anim', 'visibility'] },
    {
      id: 'glass',
      label: 'Glass of the tank and thermometer',
      groups: ['line', 'area', 'visibility'],
    },
    { id: 'icon', label: 'Icon', groups: ['icon', 'anim', 'visibility', 'actions'] },
  ],
  tap: { action: 'more-info' },
  stub: { entity: { domains: ['sensor'], deviceClass: 'battery' }, extra: { style: 'radial' } },
  grid: { columns: 6, rows: 4, minColumns: 3, minRows: 2 },
});
