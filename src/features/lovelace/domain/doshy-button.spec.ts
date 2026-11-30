import { makeSpec } from '@/features/lovelace/domain/lovelace-common.spec';

/** doshy-button: the super button for any entity. Every part (icon, icon background, name, state, secondary line, badge) styles on its own; rules restyle it by state. */
export const BUTTON_SPEC = makeSpec({
  type: 'doshy-button',
  name: 'Doshy Button',
  description:
    'A button for any entity or action, with every part styled on its own: icon, glow, name, state, second line and badge.',
  icon: 'mdi:gesture-tap-button',
  fields: [
    { key: 'entity', kind: 'entity', label: 'Entity' },
    {
      key: 'layout',
      kind: 'select',
      label: 'Layout',
      choices: ['vertical', 'horizontal', 'compact', 'icon'].map((v) => ({ value: v, label: v })),
      default: 'vertical',
    },
    { key: 'show_icon', kind: 'boolean', label: 'Show the icon', default: true },
    { key: 'show_name', kind: 'boolean', label: 'Show the name', default: true },
    { key: 'show_state', kind: 'boolean', label: 'Show the state', default: true },
    {
      key: 'secondary',
      kind: 'text',
      label: 'Second line',
      help: 'A template: {{ attr.brightness_pct }}%, {{ states("sensor.x") | round(1) }} W',
    },
    {
      key: 'badge',
      kind: 'text',
      label: 'Badge',
      help: 'A short template shown in the corner of the icon.',
    },
    {
      key: 'active_color',
      kind: 'color',
      label: 'Colour when on',
      help: 'state: the light colour or the card accent. Or any CSS colour.',
      default: 'state',
    },
    {
      key: 'fill_when_on',
      kind: 'boolean',
      label: 'Fill the button with the colour when on',
      default: false,
    },
  ],
  elements: [
    { id: 'icon', label: 'Icon', groups: ['icon', 'anim', 'visibility', 'actions'] },
    { id: 'icon_bg', label: 'Icon background and glow', groups: ['box', 'anim'] },
    { id: 'name', label: 'Name', groups: ['text', 'visibility', 'actions'] },
    { id: 'state', label: 'State', groups: ['text', 'visibility', 'actions'] },
    { id: 'secondary', label: 'Second line', groups: ['text', 'visibility'] },
    { id: 'badge', label: 'Badge', groups: ['text', 'box', 'anim', 'visibility'] },
  ],
  stub: { entity: { domains: ['light', 'switch', 'fan', 'input_boolean'] } },
  grid: { columns: 6, rows: 2, minColumns: 3, minRows: 1 },
  tap: { action: 'toggle' },
  hold: { action: 'more-info' },
});
