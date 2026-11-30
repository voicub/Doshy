import { makeSpec } from '@/features/lovelace/domain/lovelace-common.spec';

const choice = (values: string[]) => values.map((v) => ({ value: v, label: v }));

/** doshy-quick: a grid, rail or row of pills of big action buttons. */
export const QUICK_SPEC = makeSpec({
  type: 'doshy-quick',
  name: 'Doshy Quick Actions',
  description:
    'A grid, rail or row of pills of big action buttons: entities that glow when on, scenes, scripts or any action, each with its own colour, tap, hold and double tap.',
  icon: 'mdi:gesture-tap',
  fields: [
    {
      key: 'items',
      kind: 'list',
      label: 'Buttons',
      itemLabel: 'Button',
      tab: 'content',
      help: 'Each row is an entity or an action. A row with an entity toggles it on tap and opens its details on hold.',
      item: [
        { key: 'entity', kind: 'entity', label: 'Entity' },
        { key: 'name', kind: 'text', label: 'Name', help: 'Empty: the entity name.' },
        { key: 'icon', kind: 'icon', label: 'Icon' },
        {
          key: 'color',
          kind: 'color',
          label: 'Colour when on',
          help: 'Any CSS colour. Empty: the light colour or the card accent.',
        },
        {
          key: 'state',
          kind: 'text',
          label: 'Text under the name',
          help: 'A template, for example {{ attr.brightness_pct }}%. Empty: the state.',
        },
        { key: 'confirm', kind: 'boolean', label: 'Ask before running' },
        { key: 'tap_action', kind: 'action', label: 'Tap action' },
        { key: 'hold_action', kind: 'action', label: 'Hold action' },
        { key: 'double_tap_action', kind: 'action', label: 'Double tap action' },
      ],
    },
    {
      key: 'layout',
      kind: 'select',
      label: 'Layout',
      choices: choice(['grid', 'rail', 'pills']),
      default: 'grid',
      help: 'grid: tiles in columns. rail: one row that scrolls sideways. pills: small buttons that wrap.',
    },
    {
      key: 'columns',
      kind: 'slider',
      label: 'Columns',
      min: 1,
      max: 6,
      step: 1,
      default: 3,
      when: { key: 'layout', equals: 'grid' },
    },
    { key: 'show_name', kind: 'boolean', label: 'Show names', default: true },
    { key: 'show_state', kind: 'boolean', label: 'Show the state', default: true },
    {
      key: 'active_color',
      kind: 'color',
      label: 'Colour when on',
      help: 'state: the light colour or the card accent. Or any CSS colour. A row can set its own.',
      default: 'state',
    },
    {
      key: 'haptic',
      kind: 'boolean',
      label: 'Buzz on tap',
      default: true,
      tab: 'advanced',
      help: 'A short vibration on touch devices that have one.',
    },
    {
      key: 'confirm',
      kind: 'boolean',
      label: 'Ask before every tap',
      default: false,
      tab: 'advanced',
      help: 'A row can override this with its own setting.',
    },
  ],
  elements: [
    { id: 'title', label: 'Title', groups: ['text', 'visibility'] },
    { id: 'tile', label: 'Button', groups: ['box', 'anim', 'visibility'] },
    { id: 'icon', label: 'Icon', groups: ['icon', 'anim', 'visibility'] },
    { id: 'icon_bg', label: 'Icon disc and glow', groups: ['box', 'anim'] },
    { id: 'name', label: 'Name', groups: ['text', 'visibility'] },
    { id: 'state', label: 'State', groups: ['text', 'visibility'] },
  ],
  stub: {
    entities: { key: 'items', domains: ['light', 'switch', 'scene', 'script', 'fan'], count: 6 },
  },
  grid: { columns: 12, rows: 3, minColumns: 4, minRows: 2 },
});
