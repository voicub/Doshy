import { makeSpec } from '@/features/lovelace/domain/lovelace-common.spec';
import type { ElementSpec, FieldSpec } from '@/features/lovelace/domain/lovelace-spec.model';

const choices = (values: string[]) => values.map((v) => ({ value: v, label: v }));
const flag = (key: string, label: string, def: boolean, help?: string): FieldSpec => ({
  key,
  kind: 'boolean',
  label,
  default: def,
  ...(help ? { help } : {}),
});
const color = (key: string, label: string): FieldSpec => ({
  key,
  kind: 'color',
  label,
  tab: 'look',
  help: 'Any CSS colour. Empty: the default of this status.',
});
const MORE_INFO = { action: 'more-info' } as const;

const PERSON_ROW: readonly FieldSpec[] = [
  {
    key: 'entity',
    kind: 'entity',
    label: 'Person',
    domains: ['person', 'device_tracker'],
    required: true,
  },
  { key: 'name', kind: 'text', label: 'Name shown' },
  {
    key: 'picture',
    kind: 'text',
    label: 'Picture address',
    help: 'A path such as /local/anna.jpg. Empty: the picture of the person, else initials.',
  },
  { key: 'color', kind: 'color', label: 'Ring colour (any status)' },
  {
    key: 'tracker_entity',
    kind: 'entity',
    label: 'Device tracker',
    domains: ['device_tracker'],
    help: 'Where the position, speed and battery come from. Empty: the tracker the person entity names.',
  },
  {
    key: 'battery_entity',
    kind: 'entity',
    label: 'Battery sensor',
    domains: ['sensor'],
    deviceClass: 'battery',
  },
  { key: 'hide_battery', kind: 'boolean', label: 'Hide the battery' },
  { key: 'hide_distance', kind: 'boolean', label: 'Hide the distance' },
  { key: 'hide_zone', kind: 'boolean', label: 'Hide the zone' },
];

const ELEMENTS: readonly ElementSpec[] = [
  {
    id: 'avatar',
    label: 'Avatar (picture or initials)',
    groups: ['icon', 'box', 'anim', 'visibility', 'actions'],
    tap: MORE_INFO,
  },
  {
    id: 'ring',
    label: 'Status ring (width = thickness, dash = pattern)',
    groups: ['line', 'anim', 'visibility'],
  },
  { id: 'initials', label: 'Initials', groups: ['text'] },
  { id: 'name', label: 'Name', groups: ['text', 'visibility', 'actions'], tap: MORE_INFO },
  { id: 'status', label: 'Zone text', groups: ['text', 'visibility'] },
  { id: 'distance', label: 'Distance from home', groups: ['text', 'visibility'] },
  { id: 'last_seen', label: 'Time in this place', groups: ['text', 'visibility'] },
  { id: 'battery', label: 'Battery badge', groups: ['text', 'box', 'anim', 'visibility'] },
  { id: 'summary', label: 'Summary line (stack layout)', groups: ['text', 'visibility'] },
];

/** doshy-people: who is home, away, in a zone or driving, as avatars with a status ring. */
export const PEOPLE_SPEC = makeSpec({
  type: 'doshy-people',
  name: 'Doshy People',
  description:
    'Avatars with a status ring (home, away, zone, driving, unknown), battery, distance from home and zone, in a row, grid, list or stack.',
  icon: 'mdi:account-multiple',
  fields: [
    {
      key: 'entities',
      kind: 'entities',
      label: 'People',
      domains: ['person', 'device_tracker'],
      help: 'Person or device tracker entities. Leave empty when you list them under per person options.',
    },
    {
      key: 'people',
      kind: 'list',
      label: 'Per person options',
      itemLabel: 'Person',
      item: PERSON_ROW,
      help: 'Name, picture, ring colour, tracker and battery for one person; the person is added to the card when not listed above.',
    },
    {
      key: 'layout',
      kind: 'select',
      label: 'Layout',
      choices: choices(['row', 'grid', 'list', 'stack']),
      default: 'row',
    },
    {
      key: 'avatar_size',
      kind: 'slider',
      label: 'Avatar size',
      unit: 'px',
      min: 32,
      max: 120,
      step: 2,
      default: 64,
    },
    {
      key: 'sort',
      kind: 'select',
      label: 'Order',
      choices: choices(['config', 'home_first', 'name']),
      default: 'config',
      help: 'config: as listed. home_first: people at home first. name: alphabetical.',
    },
    flag('show_name', 'Show the name', true),
    flag('show_status', 'Show the zone', true),
    flag('show_distance', 'Show the distance from home', true),
    flag('show_battery', 'Show the battery', true),
    flag('show_last_seen', 'Show the time in this place (list and grid)', true),
    {
      key: 'distance_unit',
      kind: 'select',
      label: 'Distance unit',
      choices: choices(['auto', 'km', 'mi']),
      default: 'auto',
      help: 'auto follows the unit system of Home Assistant.',
    },
    {
      key: 'home_zone',
      kind: 'entity',
      label: 'Home zone',
      domains: ['zone'],
      default: 'zone.home',
      tab: 'advanced',
    },
    color('color_home', 'Ring: home'),
    color('color_away', 'Ring: away'),
    color('color_zone', 'Ring: in a named zone'),
    color('color_driving', 'Ring: driving'),
    color('color_unknown', 'Ring: unknown'),
  ],
  elements: ELEMENTS,
  stub: { entities: { domains: ['person'], count: 3 } },
  grid: { columns: 12, rows: 2, minColumns: 3, minRows: 1 },
});
