const five = ['scene.movie', 'scene.morning', 'scene.dinner', 'script.goodnight', 'scene.party'];

export const scenarios = {
  'scenes-carousel': {
    cards: [
      {
        cols: 12,
        config: {
          type: 'custom:doshy-scenes',
          name: 'Scenes',
          icon: 'mdi:palette-swatch',
          entities: five,
          show_last: true,
        },
      },
      {
        cols: 12,
        config: {
          type: 'custom:doshy-scenes',
          name: 'Big posters',
          entities: five,
          poster_width: 200,
          poster_height: 130,
          look: { preset: 'candy-pop' },
        },
      },
    ],
  },
  'scenes-grid': {
    cards: [
      {
        cols: 12,
        config: {
          type: 'custom:doshy-scenes',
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
          type: 'custom:doshy-scenes',
          name: 'Three columns',
          layout: 'grid',
          columns: 3,
          entities: five,
        },
      },
    ],
  },
  'scenes-list': {
    cards: [
      {
        cols: 12,
        config: {
          type: 'custom:doshy-scenes',
          name: 'List',
          layout: 'list',
          entities: five,
          show_last: true,
        },
      },
      {
        cols: 12,
        config: { type: 'custom:doshy-scenes', name: 'Chips', layout: 'chips', entities: five },
      },
    ],
  },
  'scenes-rows': {
    cards: [
      {
        cols: 12,
        config: {
          type: 'custom:doshy-scenes',
          name: 'Per poster options',
          entities: [
            { entity: 'scene.movie', name: 'Cinema', color: '#8e5bff', icon: 'mdi:movie-open' },
            {
              entity: 'scene.morning',
              color: '#ffb347',
              tap_action: {
                action: 'perform-action',
                perform_action: 'script.turn_on',
                target: { entity_id: 'script.goodnight' },
              },
            },
            {
              entity: 'script.goodnight',
              picture: '/local/missing.jpg',
              hold_action: { action: 'navigate', navigation_path: '/lovelace/night' },
            },
            'scene.dinner',
          ],
          elements: { name: { font_weight: 800 }, poster: { radius: 22 } },
          rules: [
            {
              entity: 'scene.dinner',
              operator: '!=',
              value: 'unknown',
              element: 'name',
              style: { color: '#ffe38a' },
            },
          ],
        },
      },
    ],
  },
  'scenes-eco': {
    cards: [
      {
        cols: 12,
        config: { type: 'custom:doshy-scenes', name: 'Eco', performance: 'eco', entities: five },
      },
    ],
  },
  'scenes-empty': { cards: [{ cols: 12, config: { type: 'custom:doshy-scenes' } }] },
};
