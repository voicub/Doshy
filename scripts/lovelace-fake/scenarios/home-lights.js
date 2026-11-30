const five = ['light.living_room', 'light.kitchen', 'light.desk', 'light.hall', 'light.bedroom'];

export const scenarios = {
  'lights-orbs': {
    cards: [
      {
        cols: 12,
        config: {
          type: 'custom:doshy-lights',
          name: 'Lights',
          icon: 'mdi:lightbulb-group',
          entities: five,
        },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-lights',
          name: 'Sorted, big, picker',
          entities: five,
          sort: 'on_first',
          orb_size: 84,
          picker: 'button',
          look: { preset: 'cyber-neon' },
        },
      },
    ],
  },
  'lights-list': {
    cards: [
      {
        cols: 12,
        config: {
          type: 'custom:doshy-lights',
          name: 'Lights',
          layout: 'list',
          entities: five,
          sort: 'brightness',
          picker: 'button',
        },
      },
      {
        cols: 12,
        config: { type: 'custom:doshy-lights', name: 'Chips', layout: 'chips', entities: five },
      },
    ],
  },
  'lights-grid': {
    cards: [
      {
        cols: 12,
        config: {
          type: 'custom:doshy-lights',
          name: 'Grid',
          layout: 'grid',
          columns: 2,
          entities: five,
          sort: 'name',
        },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-lights',
          name: 'Grid of three',
          layout: 'grid',
          columns: 3,
          entities: five.slice(0, 3),
          look: { preset: 'candy-pop' },
        },
      },
    ],
  },
  'lights-area': {
    cards: [
      {
        cols: 12,
        config: {
          type: 'custom:doshy-lights',
          name: 'Living Room',
          area: 'Living Room',
          layout: 'list',
        },
      },
      { cols: 12, config: { type: 'custom:doshy-lights', name: 'Nowhere', area: 'cellar' } },
      { cols: 12, config: { type: 'custom:doshy-lights', name: 'Empty' } },
    ],
  },
  'lights-rows': {
    cards: [
      {
        cols: 12,
        config: {
          type: 'custom:doshy-lights',
          name: 'Per row options',
          entities: [
            'light.hall',
            {
              entity: 'light.living_room',
              name: 'Sofa lamp',
              icon: 'mdi:floor-lamp',
              color: '#7aa2ff',
              tap_action: {
                action: 'perform-action',
                perform_action: 'scene.turn_on',
                target: { entity_id: 'scene.movie' },
              },
            },
            {
              entity: 'light.kitchen',
              hold_action: { action: 'navigate', navigation_path: '/lovelace/kitchen' },
            },
          ],
          elements: { count: { color: '#ffb347' }, name: { font_weight: 800 }, ring: { width: 5 } },
          rules: [
            {
              entity: 'light.hall',
              operator: '=',
              value: 'on',
              element: 'name',
              style: { color: '#ffd166' },
            },
          ],
        },
      },
    ],
  },
  'lights-states': {
    cards: [
      {
        cols: 12,
        config: {
          type: 'custom:doshy-lights',
          name: 'Odd states',
          entities: [
            'light.ghost',
            'light.bedroom',
            'light.nope',
            'switch.coffee',
            'switch.garden_pump',
          ],
          drag_to_dim: false,
        },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-lights',
          name: 'Odd states (list)',
          layout: 'list',
          entities: ['light.ghost', 'switch.garden_pump', 'light.nope'],
        },
      },
    ],
  },
  'lights-eco': {
    cards: [
      {
        cols: 12,
        config: { type: 'custom:doshy-lights', name: 'Eco', performance: 'eco', entities: five },
      },
    ],
  },
  'lights-full': {
    cards: [
      {
        cols: 12,
        config: {
          type: 'custom:doshy-lights',
          name: 'Full',
          performance: 'full',
          entities: five,
          look: { preset: 'aurora' },
        },
      },
    ],
  },
};
