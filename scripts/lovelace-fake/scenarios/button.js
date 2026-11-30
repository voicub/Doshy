export const scenarios = {
  button: {
    cards: [
      { cols: 6, config: { type: 'custom:doshy-button', entity: 'light.living_room' } },
      { cols: 6, config: { type: 'custom:doshy-button', entity: 'light.bedroom', fill_when_on: true } },
      { cols: 6, config: { type: 'custom:doshy-button', entity: 'sensor.living_temperature', layout: 'horizontal', secondary: '{{ states("sensor.living_humidity") }} % humidity', look: { preset: 'cyber-neon' } } },
      { cols: 6, config: { type: 'custom:doshy-button', entity: 'light.kitchen', layout: 'icon', badge: '{{ attr.brightness | float / 2.55 | round(0) }}', elements: { icon: { animation: 'pulse' }, badge: { color: '#000' } }, look: { preset: 'candy-pop' } } },
      { cols: 12, config: { type: 'custom:doshy-button', entity: 'sensor.power_now', layout: 'horizontal', rules: [{ operator: '>', value: 1000, element: 'icon', style: { color: '#ff5555', animation: 'breathe' } }], look: { preset: 'terminal-green' } } },
    ],
  },
};
