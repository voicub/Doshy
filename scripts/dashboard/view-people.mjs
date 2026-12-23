// The people view: who is home, the health rings (values hidden until tapped), the week as a timeline and a map. The map and the timeline stay off a phone.
import { SCREEN, rows } from './cards.mjs';
import { noted, viewOf } from './view-shell.mjs';

export function peopleView(home, { doshy, ha, section }) {
  if (!home.persons.length) return null;
  const persons = home.persons;
  const wide = { cols: 12, show: SCREEN.notPhone };
  return viewOf('People', 'people', 'mdi:account-group-outline', [
    section('People', 'mdi:account-multiple-outline', [
      doshy('people', { entities: persons, layout: 'grid', avatar_size: 72 }, { cols: 12 }),
    ]),
    section('Health', 'mdi:heart-pulse', [
      noted(
        doshy('health', { entities: persons, variant: 'rings', hide_values: true }, { cols: 12 }),
        'health values are hidden until tapped. Anyone who opens this dashboard sees these rings, so leave this section out of a shared wall display.',
      ),
    ]),
    section(
      'Week at a glance',
      'mdi:timeline-clock-outline',
      [doshy('timeline', { entities: rows(persons), period: 'week' }, wide)],
      { where: { show: SCREEN.notPhone } },
    ),
    section(
      'Where everyone is',
      'mdi:map-marker-outline',
      [
        noted(
          ha('map', { entities: rows(persons), hours_to_show: 24, default_zoom: 13 }, wide),
          'the map shows where people are. It is hidden on phones and loads only when this view is open.',
        ),
      ],
      { where: { show: SCREEN.notPhone } },
    ),
  ]);
}
