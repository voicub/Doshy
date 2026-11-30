export const scenarios = {
  'room-area': {
    cards: [
      {
        cols: 12,
        config: {
          type: 'custom:doshy-room',
          area: 'living_room',
          name: 'Living Room',
          show_orb_names: true,
          entities: [
            'switch.coffee',
            { entity: 'lock.front', name: 'Door' },
            { entity: 'cover.living_blinds', name: 'Blinds' },
            'sensor.outside_temperature',
          ],
        },
      },
      {
        cols: 12,
        config: { type: 'custom:doshy-room', area: 'Kitchen', look: { preset: 'cyber-neon' } },
      },
    ],
  },
  'room-manual': {
    cards: [
      {
        cols: 12,
        config: {
          type: 'custom:doshy-room',
          name: 'Bedroom',
          icon: 'mdi:bed',
          lights: ['light.bedroom', 'light.hall'],
          temperature: 'sensor.outside_temperature',
          presence: 'binary_sensor.hall_motion',
          scenes: [
            { entity: 'scene.movie', name: 'Cinema' },
            'scene.dinner',
            { entity: 'script.goodnight', icon: 'mdi:weather-night' },
          ],
          entities: [
            { entity: 'fan.bedroom', name: 'Fan', color: '#6fd6c4' },
            { entity: 'switch.garden_pump', name: 'Pump' },
          ],
          orb_size: 52,
          elements: { title: { color: '#ffd166' }, orb: { glow: 40 }, scene: { radius: 8 } },
          rules: [
            {
              entity: 'sensor.outside_temperature',
              operator: '<',
              value: 10,
              element: 'temperature',
              style: { color: '#7ab8ff' },
            },
          ],
        },
      },
    ],
  },
  'room-empty': {
    cards: [
      { cols: 12, config: { type: 'custom:doshy-room' } },
      { cols: 12, config: { type: 'custom:doshy-room', area: 'cellar', name: 'Cellar' } },
    ],
  },
  'room-eco': {
    cards: [
      {
        cols: 12,
        config: { type: 'custom:doshy-room', area: 'living_room', name: 'Eco', performance: 'eco' },
      },
    ],
  },
};
