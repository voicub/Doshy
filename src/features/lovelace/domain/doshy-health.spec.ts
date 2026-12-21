import { HEALTH_FOOTNOTE, METRICS, RING_METRICS } from '@/features/lovelace/domain/health.adapter';
import { makeSpec } from '@/features/lovelace/domain/lovelace-common.spec';
import type {
  Choice,
  ElementSpec,
  FieldSpec,
} from '@/features/lovelace/domain/lovelace-spec.model';

const choices = (values: string[]): Choice[] => values.map((v) => ({ value: v, label: v }));
const flag = (key: string, label: string, def: boolean, help?: string): FieldSpec => ({
  key,
  kind: 'boolean',
  label,
  default: def,
  ...(help ? { help } : {}),
});
const MORE_INFO = { action: 'more-info' } as const;

/** The metrics a plot or a tile can show: the numbers, not the goal sensors, the phone or the words. */
const SHOWN = METRICS.filter(
  (m) =>
    m.kind !== 'state' &&
    m.kind !== 'timestamp' &&
    m.kind !== 'categorical' &&
    m.group !== 'phone' &&
    !m.id.endsWith('_goal'),
);
const metricChoices: Choice[] = SHOWN.map((m) => ({ value: m.id, label: m.label }));
const allChoices: Choice[] = METRICS.map((m) => ({ value: m.id, label: m.label }));
const goalChoices: Choice[] = RING_METRICS.flatMap((r) => {
  const m = METRICS.find((x) => x.id === r.id);
  return m ? [{ value: m.id, label: m.label }] : [];
});

const GOAL_ROW: readonly FieldSpec[] = [
  { key: 'metric', kind: 'select', label: 'Metric', choices: goalChoices, required: true },
  {
    key: 'value',
    kind: 'number',
    label: 'Daily goal',
    min: 1,
    help: 'In the metric unit: steps, floors, minutes, kcal, hours of sleep as minutes, metres for distance, ml for water.',
    required: true,
  },
];

const OVERRIDE_ROW: readonly FieldSpec[] = [
  {
    key: 'person',
    kind: 'entity',
    label: 'Person',
    domains: ['person'],
    help: 'Empty: the first person of the card.',
  },
  { key: 'metric', kind: 'select', label: 'Metric', choices: allChoices, required: true },
  {
    key: 'entity',
    kind: 'entity',
    label: 'Sensor to use',
    domains: ['sensor', 'input_number', 'number', 'input_text', 'text'],
    help: 'Any entity of any source: the Companion app, Health Auto Export, Withings, Garmin, Oura, a template sensor.',
  },
  {
    key: 'ignore',
    kind: 'boolean',
    label: 'Use nothing for this metric',
    help: 'Stops Doshy from guessing a sensor for this metric.',
  },
];

const RING_ELEMENTS: readonly ElementSpec[] = RING_METRICS.map((r) => ({
  id: `ring_${r.id}`,
  label: `Ring: ${METRICS.find((m) => m.id === r.id)?.label ?? r.id}`,
  groups: ['line', 'anim', 'visibility'],
}));

const ELEMENTS: readonly ElementSpec[] = [
  {
    id: 'avatar',
    label: 'Avatar (picture or initials)',
    groups: ['box', 'text', 'visibility', 'actions'],
    tap: MORE_INFO,
  },
  { id: 'name', label: 'Name', groups: ['text', 'visibility', 'actions'], tap: MORE_INFO },
  {
    id: 'activity',
    label: 'What the phone says the person is doing',
    groups: ['text', 'visibility'],
  },
  { id: 'freshness', label: 'How old the data is', groups: ['text', 'visibility'] },
  ...RING_ELEMENTS,
  { id: 'ring_track', label: 'Ring track (the grey part)', groups: ['line', 'visibility'] },
  { id: 'core', label: 'Number in the middle of the rings', groups: ['text', 'visibility'] },
  {
    id: 'tile',
    label: 'Tile (one metric)',
    groups: ['box', 'anim', 'visibility', 'actions'],
    tap: MORE_INFO,
  },
  { id: 'label', label: 'Label of a metric', groups: ['text', 'visibility'] },
  { id: 'numeral', label: 'Number of a metric', groups: ['text', 'anim', 'visibility'] },
  { id: 'unit', label: 'Unit of a metric', groups: ['text', 'visibility'] },
  { id: 'goal', label: 'Goal text ("of 8,000")', groups: ['text', 'visibility'] },
  { id: 'bar', label: 'Goal bar of a tile', groups: ['area', 'visibility'] },
  { id: 'stages', label: 'Sleep stages bar', groups: ['box', 'area', 'visibility'] },
  { id: 'bars', label: 'Bars of the week or the month', groups: ['area', 'visibility'] },
  { id: 'line', label: 'Trend line', groups: ['line', 'anim', 'visibility'] },
  { id: 'area', label: 'Area under the trend line', groups: ['area', 'visibility'] },
  { id: 'trend', label: 'Trend plate', groups: ['box', 'visibility', 'actions'], tap: MORE_INFO },
  { id: 'reveal', label: 'Show values button', groups: ['text', 'box', 'visibility'] },
  { id: 'empty', label: 'Message when nothing was found', groups: ['text', 'box', 'visibility'] },
  { id: 'footer', label: 'The line under the card', groups: ['text', 'visibility'] },
];

/** doshy-health: how the people of the home are doing, from the health sensors Home Assistant has: rings, tiles, sleep, trends. */
export const HEALTH_SPEC = makeSpec({
  type: 'doshy-health',
  name: 'Doshy Health',
  description:
    'Activity rings, steps, heart rate, sleep and trends of the people in your home, found from the health sensors of the Companion app, Health Auto Export or any integration. For information only.',
  icon: 'mdi:heart-pulse',
  heading: false,
  fields: [
    {
      key: 'entity',
      kind: 'entity',
      label: 'Person',
      domains: ['person'],
      help: 'Doshy finds this person’s health sensors by itself (their phone, then names). Fix a wrong or missing one under Sensors.',
    },
    {
      key: 'entities',
      kind: 'entities',
      label: 'More people',
      domains: ['person'],
      help: 'Show several people on the card, side by side or one under the other (layout).',
    },
    {
      key: 'variant',
      kind: 'select',
      label: 'Variant',
      choices: choices(['rings', 'summary', 'sleep', 'trend', 'compact']),
      default: 'rings',
      help: 'rings: activity rings. summary: tiles. sleep: last night and the week. trend: lines and bars. compact: one line per person.',
    },
    {
      key: 'layout',
      kind: 'select',
      label: 'Layout for several people',
      choices: choices(['row', 'stack']),
      default: 'row',
      help: 'row: side by side where it fits. stack: one under the other.',
    },
    {
      key: 'metrics',
      kind: 'multiselect',
      label: 'Metrics',
      choices: metricChoices,
      help: 'The rings, tiles or plots to show. Empty: what the variant usually shows. Ones Doshy found nothing for are left out.',
    },
    {
      key: 'period',
      kind: 'select',
      label: 'Trend period',
      choices: [
        { value: 'week', label: 'Last 7 days' },
        { value: 'month', label: 'Last 30 days' },
      ],
      default: 'week',
    },
    {
      key: 'goals',
      kind: 'list',
      label: 'Goals',
      itemLabel: 'Goal',
      item: GOAL_ROW,
      help: 'A daily goal per metric for every person on the card. Without one the phone’s own goal sensor, else a common default.',
    },
    {
      key: 'overrides',
      kind: 'list',
      label: 'Sensors',
      itemLabel: 'Sensor',
      item: OVERRIDE_ROW,
      help: 'Choose which entity feeds a metric when the automatic choice is wrong or missing.',
    },
    {
      key: 'units',
      kind: 'select',
      label: 'Units',
      choices: choices(['auto', 'metric', 'imperial']),
      default: 'auto',
      help: 'auto follows the unit system of Home Assistant.',
    },
    {
      key: 'hide_values',
      kind: 'boolean',
      label: 'Hide the values until tapped',
      default: false,
      help: 'Shows dashes and a "Show values" button. A Lovelace dashboard can be opened by everyone who may see it: hide the values on a shared screen.',
    },
    flag('show_name', 'Show the name', true),
    flag('show_avatar', 'Show the avatar', true),
    flag('show_activity', 'Show what the person is doing', true),
    flag('show_freshness', 'Show how old the data is', true),
    flag('show_footer', `Show the line "${HEALTH_FOOTNOTE}"`, true),
    {
      key: 'ring_size',
      kind: 'slider',
      label: 'Ring size',
      unit: 'px',
      min: 80,
      max: 240,
      step: 4,
      default: 132,
    },
    {
      key: 'graph_height',
      kind: 'slider',
      label: 'Plot height',
      unit: 'px',
      min: 40,
      max: 200,
      step: 4,
      default: 64,
    },
  ],
  elements: ELEMENTS,
  // a card picked from the list starts with the values hidden: the picker preview then shows no health value
  stub: { entity: { domains: ['person'] }, extra: { hide_values: true } },
  grid: { columns: 12, rows: 4, minColumns: 4, minRows: 2 },
});
