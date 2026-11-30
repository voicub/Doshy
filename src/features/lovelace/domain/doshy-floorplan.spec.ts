import { makeSpec } from '@/features/lovelace/domain/lovelace-common.spec';

const choice = (values: readonly string[]) => values.map((v) => ({ value: v, label: v }));

/** doshy-floorplan: a floor plan from a JSON plan in the config, with live device overlays, pan and zoom. Works without Doshy's server. */
export const FLOORPLAN_SPEC = makeSpec({
  type: 'doshy-floorplan',
  name: 'Doshy Floor Plan',
  description:
    'A floor plan drawn from a plan you paste into the config (rooms as rectangles or polygons, devices as points) with live lights, doors and temperatures, room tints, pan and zoom.',
  icon: 'mdi:floor-plan',
  fields: [
    {
      key: 'plan',
      kind: 'object',
      label: 'Plan',
      required: true,
      help: 'width, height, optional background address, rooms (name, rect [x, y, w, h] or points [[x, y], ...], temperature, occupancy) and devices (entity, x, y, name, icon). See the doc page for the schema.',
    },
    {
      key: 'tint',
      kind: 'select',
      label: 'Room tint',
      choices: choice(['temperature', 'occupancy', 'none']),
      default: 'temperature',
      help: "temperature: blue to red from each room's temperature sensor. occupancy: rooms light up while their occupancy entity is on.",
    },
    {
      key: 'min_temp',
      kind: 'number',
      label: 'Coldest tint (degrees)',
      default: 16,
      step: 0.5,
      when: { key: 'tint', equals: 'temperature' },
    },
    {
      key: 'max_temp',
      kind: 'number',
      label: 'Warmest tint (degrees)',
      default: 28,
      step: 0.5,
      when: { key: 'tint', equals: 'temperature' },
    },
    { key: 'show_labels', kind: 'boolean', label: 'Show room names', default: true },
    {
      key: 'show_values',
      kind: 'boolean',
      label: 'Show temperatures and sensor values',
      default: true,
    },
    {
      key: 'zoom',
      kind: 'boolean',
      label: 'Pan and zoom',
      default: true,
      help: 'Drag to pan, Ctrl and wheel or pinch to zoom, buttons in the corner.',
    },
  ],
  elements: [
    { id: 'title', label: 'Title', groups: ['text', 'visibility'] },
    { id: 'background', label: 'Background picture', groups: ['visibility', 'box'] },
    { id: 'room', label: 'Rooms', groups: ['line', 'area', 'visibility'] },
    { id: 'room_label', label: 'Room names', groups: ['text', 'visibility'] },
    {
      id: 'device',
      label: 'Device marker',
      groups: ['box', 'anim', 'visibility'],
      tap: { action: 'toggle' },
      hold: { action: 'more-info' },
    },
    { id: 'device_icon', label: 'Device icon', groups: ['icon', 'anim'] },
    { id: 'device_value', label: 'Sensor value', groups: ['text', 'visibility'] },
    { id: 'controls', label: 'Zoom buttons', groups: ['box', 'visibility'] },
  ],
  stub: {
    extra: {
      plan: {
        width: 1000,
        height: 600,
        rooms: [
          { name: 'Living room', rect: [0, 0, 560, 600] },
          { name: 'Kitchen', rect: [560, 0, 440, 320] },
          {
            name: 'Bedroom',
            points: [
              [560, 320],
              [1000, 320],
              [1000, 600],
              [560, 600],
            ],
          },
        ],
        devices: [],
      },
    },
  },
  grid: { columns: 12, rows: 6, minColumns: 4, minRows: 3 },
});
