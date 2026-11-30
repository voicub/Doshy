import { makeSpec } from '@/features/lovelace/domain/lovelace-common.spec';
import { LIGHT_SORTS } from '@/features/lovelace/domain/lovelace-home-light.utils';
import type { FieldSpec } from '@/features/lovelace/domain/lovelace-spec.model';

const choices = (values: readonly string[]) => values.map((v) => ({ value: v, label: v }));

const ROW_FIELDS: readonly FieldSpec[] = [
  {
    key: 'entity',
    kind: 'entity',
    label: 'Light',
    domains: ['light', 'switch', 'input_boolean'],
    required: true,
  },
  { key: 'name', kind: 'text', label: 'Name', help: 'Instead of the friendly name.' },
  { key: 'icon', kind: 'icon', label: 'Icon' },
  {
    key: 'color',
    kind: 'color',
    label: 'Glow colour',
    help: 'Instead of the real colour of the light. Any CSS colour.',
  },
  { key: 'tap_action', kind: 'action', label: 'Tap action', help: 'Instead of toggling.' },
  {
    key: 'hold_action',
    kind: 'action',
    label: 'Hold action',
    help: 'Instead of opening the details.',
  },
];

/** doshy-lights: glowing orbs (or a list, chips, a grid) for a group of lights. The colour is the real colour of the light, the glow its brightness; drag to dim. */
export const LIGHTS_SPEC = makeSpec({
  type: 'doshy-lights',
  name: 'Doshy Lights',
  description:
    'Glowing orbs in the real colour of each light: tap to switch, drag to dim, hold for details. A room switch, counts, colour picker, four layouts.',
  icon: 'mdi:lightbulb-group',
  heading: true,
  fields: [
    {
      key: 'entities',
      kind: 'list',
      label: 'Lights',
      itemLabel: 'Light',
      item: ROW_FIELDS,
      help: 'Each light can have its own name, icon, glow colour and actions. In YAML a row may be just an entity id.',
    },
    {
      key: 'area',
      kind: 'text',
      label: 'Area',
      help: 'An area id or name (living_room, Living Room): every light of the area is added. Needs the area set in Home Assistant.',
    },
    {
      key: 'layout',
      kind: 'select',
      label: 'Layout',
      choices: choices(['orbs', 'list', 'chips', 'grid']),
      default: 'orbs',
    },
    {
      key: 'sort',
      kind: 'select',
      label: 'Order',
      choices: LIGHT_SORTS.map((v) => ({
        value: v,
        label: {
          none: 'as listed',
          on_first: 'lit ones first',
          name: 'by name',
          brightness: 'brightest first',
        }[v],
      })),
      default: 'none',
    },
    {
      key: 'orb_size',
      kind: 'slider',
      label: 'Orb size (px)',
      min: 36,
      max: 120,
      step: 2,
      default: 64,
      when: { key: 'layout', equals: 'orbs' },
    },
    {
      key: 'columns',
      kind: 'slider',
      label: 'Tiles per row',
      min: 1,
      max: 6,
      step: 1,
      default: 2,
      when: { key: 'layout', equals: 'grid' },
    },
    {
      key: 'drag_to_dim',
      kind: 'boolean',
      label: 'Drag to dim',
      default: true,
      help: 'Drag an orb up and down (a list row or tile left and right) to dim. Turn it off where the page must scroll over the lights.',
    },
    {
      key: 'glow_pulse',
      kind: 'boolean',
      label: 'Pulse the glow of lit lights',
      default: true,
      help: 'Slow breathing glow. Only at the full performance tier.',
    },
    { key: 'show_names', kind: 'boolean', label: 'Show names', default: true },
    { key: 'show_state', kind: 'boolean', label: 'Show brightness', default: true },
    { key: 'show_count', kind: 'boolean', label: 'Show the count (3 of 5 on)', default: true },
    {
      key: 'show_master',
      kind: 'boolean',
      label: 'Show the room switch',
      default: true,
      help: 'A chip that turns every light off (when any is on) or on.',
    },
    {
      key: 'picker',
      kind: 'select',
      label: 'Colour picker',
      choices: [
        { value: 'off', label: 'off' },
        { value: 'button', label: 'a button on each light that can change colour' },
      ],
      default: 'off',
      help: 'Opens brightness, colour temperature, a colour wheel and palette chips for that light.',
    },
  ],
  elements: [
    { id: 'title', label: 'Title', groups: ['text', 'icon', 'visibility'] },
    { id: 'count', label: 'Count', groups: ['text', 'box', 'visibility'] },
    {
      id: 'master',
      label: 'Room switch chip',
      groups: ['text', 'box', 'anim', 'visibility', 'actions'],
    },
    {
      id: 'orb',
      label: 'Orb (the light)',
      groups: ['box', 'anim', 'visibility', 'actions'],
      tap: { action: 'toggle' },
      hold: { action: 'more-info' },
    },
    { id: 'glow', label: 'Glow halo', groups: ['box', 'anim', 'visibility'] },
    { id: 'ring', label: 'Brightness ring', groups: ['line', 'visibility'] },
    { id: 'icon', label: 'Icon', groups: ['icon', 'anim', 'visibility'] },
    { id: 'name', label: 'Name', groups: ['text', 'visibility'] },
    { id: 'level', label: 'Brightness text', groups: ['text', 'visibility'] },
    { id: 'row', label: 'Row, tile or chip surface', groups: ['box', 'visibility'] },
    { id: 'tune', label: 'Picker button', groups: ['icon', 'box', 'visibility'] },
    { id: 'picker', label: 'Picker panel', groups: ['box', 'visibility'] },
    { id: 'temp', label: 'Colour temperature slider', groups: ['line', 'visibility'] },
    { id: 'wheel', label: 'Colour wheel', groups: ['box', 'visibility'] },
    { id: 'swatch', label: 'Palette chips', groups: ['box', 'visibility'] },
  ],
  stub: {
    entities: { key: 'entities', domains: ['light'], count: 5 },
    extra: { name: 'Lights', sort: 'on_first' },
  },
  grid: { columns: 12, rows: 3, minColumns: 4, minRows: 2 },
});
