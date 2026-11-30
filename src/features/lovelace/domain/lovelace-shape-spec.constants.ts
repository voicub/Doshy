import type { Choice, FieldSpec } from '@/features/lovelace/domain/lovelace-spec.model';

// Spec pieces the four shape cards share: choices, the row editor and the data fields (entities, attribute, unit, decimals).

export const choicesOf = (...values: string[]): Choice[] =>
  values.map((v) => ({ value: v, label: v }));

const ROW_FIELDS: Record<string, FieldSpec> = {
  entity: { key: 'entity', kind: 'entity', label: 'Entity' },
  name: { key: 'name', kind: 'text', label: 'Name', help: 'Empty: the entity name.' },
  icon: { key: 'icon', kind: 'icon', label: 'Icon' },
  color: {
    key: 'color',
    kind: 'color',
    label: 'Colour',
    help: 'Any CSS colour or theme variable. Empty: from the Look palette.',
  },
  group: {
    key: 'group',
    kind: 'text',
    label: 'Group',
    help: 'Rows with the same group are drawn together (a room, a floor).',
  },
  attribute: {
    key: 'attribute',
    kind: 'text',
    label: 'Attribute',
    help: 'Read this attribute instead of the state.',
  },
  value: {
    key: 'value',
    kind: 'number',
    label: 'Fixed value',
    help: 'A number instead of an entity.',
  },
  target: { key: 'target', kind: 'number', label: 'Target' },
  min: { key: 'min', kind: 'number', label: 'Scale minimum' },
  max: { key: 'max', kind: 'number', label: 'Scale maximum' },
  stack: {
    key: 'stack',
    kind: 'entities',
    label: 'Stacked entities',
    help: 'Several entities that add up to this row, drawn as segments.',
  },
  tap_action: {
    key: 'tap_action',
    kind: 'action',
    label: 'Tap action',
    help: 'Empty: open the entity details.',
  },
};

/** The fields of one row of the `entities` list, in the order given. */
export const rowItem = (...keys: string[]): FieldSpec[] => keys.map((k) => ROW_FIELDS[k]);

export const ROWS_HELP =
  'The rows. With none, the attribute rows of the single entity below are used.';

/** `entities`, the single entity with attribute rows, the unit and the decimals. */
export const dataFields = (rowKeys: string[], itemLabel: string): FieldSpec[] => [
  {
    key: 'entities',
    kind: 'list',
    label: 'Entities',
    itemLabel,
    item: rowItem(...rowKeys),
    help: ROWS_HELP,
  },
  {
    key: 'entity',
    kind: 'entity',
    label: 'Entity with attribute rows',
    help: 'An entity whose attribute (below) holds a map such as {kitchen: 120, hall: 80} or a list of {name, value}.',
  },
  {
    key: 'attribute',
    kind: 'text',
    label: 'Attribute',
    help: 'Read every row from this attribute instead of its state.',
  },
  {
    key: 'unit',
    kind: 'text',
    label: 'Unit',
    help: 'Convert every row to this unit (W, kW, Wh, kWh, MWh, C, F). Empty: power in W and energy in Wh, scaled to read well.',
  },
  {
    key: 'decimals',
    kind: 'number',
    label: 'Decimals',
    min: 0,
    max: 6,
    step: 1,
    help: 'Empty: a sensible number for the size of the value.',
  },
];

export const SHAPE_STUB = {
  entities: { domains: ['sensor'], count: 5, deviceClass: 'power' },
} as const;
