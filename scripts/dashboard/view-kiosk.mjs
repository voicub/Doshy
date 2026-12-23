// The Kiosk view: a wall tablet or a Raspberry Pi screen (800x480, 1024x600). Big touch targets, few cards, nothing that needs a mouse (no charts to drag, no dense lists): one button per
// room that opens the room's view, the house in 3D, the thermostat and the power. It has no screen conditions: you pick this view on the device (bookmark /<dashboard>/kiosk).
import { top } from './cards.mjs';
import { roomButtons } from './rooms-parts.mjs';
import { quickItems } from './view-home.mjs';

export function kioskView(home, c) {
  const { doshy, ha, section, view3d } = c;
  const power = home.energy.housePower;
  const alerts = [...home.doors, ...home.leaks];
  const sections = [
    section('Now', 'mdi:clock-outline', [
      doshy(
        'clock',
        {
          variant: 'digital',
          show_greeting: true,
          show_date: true,
          ...(home.weather ? { weather: home.weather } : {}),
          ...(home.sun ? { show_sun: true } : {}),
        },
        { cols: 12, rows: 3 },
      ),
      home.weather &&
        ha(
          'weather-forecast',
          { entity: home.weather, show_current: true, show_forecast: false },
          { cols: 12 },
        ),
      home.persons.length
        ? doshy('people', { entities: home.persons, layout: 'row', avatar_size: 56 }, { cols: 12 })
        : null,
    ]),
    home.areas.length
      ? section('Rooms', 'mdi:floor-plan', [roomButtons(c, home, { columns: 2 })])
      : null,
    // the wall screen is for looking at: no "Show 3D" button first, the house is there
    c.opts.cards3d
      ? section('Your home in 3D', 'mdi:cube-outline', [view3d('3d', { lazy: false })])
      : null,
    home.climates.length || power
      ? section('Heating and power', 'mdi:thermostat', [
          home.climates.length &&
            doshy(
              'climate',
              {
                entity: home.climates[0],
                dial_size: 220,
                show_presets: false,
                show_fan: false,
              },
              { cols: 12, rows: 7 },
            ),
          power &&
            doshy(
              'power-now',
              { entity: power, name: 'House', layout: 'ring', sparkline: 'none' },
              { cols: 12 },
            ),
        ])
      : null,
    section('Lights and scenes', 'mdi:lightbulb-group-outline', [
      doshy('quick', { items: quickItems(home), layout: 'grid', columns: 2 }, { cols: 12 }),
      home.scenes.length
        ? doshy(
            'scenes',
            { entities: top(home.scenes, 6).map((entity) => ({ entity })), layout: 'chips' },
            { cols: 12 },
          )
        : null,
      alerts.length
        ? doshy(
            'ticker',
            { entities: alerts, mode: 'rotate', notifications: false, check_battery: false },
            { cols: 12 },
          )
        : null,
    ]),
  ].filter(Boolean);
  return {
    title: 'Kiosk',
    path: 'kiosk',
    icon: 'mdi:tablet-dashboard',
    type: 'sections',
    max_columns: 3,
    dense_section_placement: true,
    sections,
  };
}
