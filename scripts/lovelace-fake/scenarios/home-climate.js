export const scenarios = {
  'climate-main': {
    cards: [
      {
        cols: 12,
        config: {
          type: 'custom:doshy-climate',
          entity: 'climate.living_room',
          name: 'Living room',
          humidifier: 'humidifier.living',
        },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-climate',
          entity: 'climate.bedroom',
          name: 'Bedroom (cooling)',
          look: { preset: 'cyber-neon' },
        },
      },
    ],
  },
  'climate-dual': {
    cards: [
      {
        cols: 12,
        config: {
          type: 'custom:doshy-climate',
          entity: 'climate.office',
          name: 'Office (heat and cool)',
        },
      },
      {
        cols: 12,
        config: { type: 'custom:doshy-climate', entity: 'climate.guest', name: 'Guest room (off)' },
      },
      {
        cols: 12,
        config: { type: 'custom:doshy-climate', entity: 'climate.broken', name: 'Broken' },
      },
    ],
  },
  'climate-fine': {
    cards: [
      {
        cols: 12,
        config: {
          type: 'custom:doshy-climate',
          entity: 'climate.living_room',
          name: 'Fine tuned',
          dial_size: 300,
          step: 1,
          show_modes: false,
          show_humidity: false,
          elements: {
            progress: { width: 18, glow: 60 },
            handle: { color: '#ffffff', width: 7 },
            target: { color: '#ffd166', font_size: 56 },
            dial: { color: 'rgba(255,255,255,.08)' },
            step: { background: 'rgba(255,255,255,.14)' },
          },
          rules: [
            {
              entity: 'climate.living_room',
              operator: '=',
              value: 'heating',
              attribute: 'hvac_action',
              element: 'status',
              style: { color: '#ff5d5d' },
            },
          ],
          look: { preset: 'candy-pop' },
        },
      },
    ],
  },
  'climate-eco': {
    cards: [
      {
        cols: 12,
        config: {
          type: 'custom:doshy-climate',
          entity: 'climate.living_room',
          name: 'Eco',
          performance: 'eco',
        },
      },
    ],
  },
  'climate-wide': {
    cards: [
      {
        cols: 12,
        rows: 5,
        config: {
          type: 'custom:doshy-climate',
          entity: 'climate.living_room',
          name: 'Wide and short',
          dial_size: 220,
        },
      },
    ],
  },
};
