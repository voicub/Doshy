// The maintenance view: updates, low batteries, leaks and the washing machine, automations, to-do lists and a short list of notices.
import { SCREEN, rows, top } from './cards.mjs';
import { viewOf } from './view-shell.mjs';

const WASHER = /washing_machine/;
const MAX_UPDATES = 100;
const MAX_AUTOMATIONS = 20;
const MAX_TODOS = 2;
const LOW_BATTERY = 30;

function updates(home, { ha, section }) {
  if (!home.updates.length) return null;
  return section('Updates', 'mdi:update', [
    ha(
      'entity-filter',
      {
        entities: top(home.updates, MAX_UPDATES),
        state_filter: ['on'],
        card: { type: 'entities', title: 'Updates available' },
        show_empty: true,
      },
      { cols: 12 },
    ),
  ]);
}

function batteries(home, { doshy, ha, section }) {
  if (!home.batteries.length) return null;
  return section('Batteries', 'mdi:battery-heart-variant', [
    ha(
      'entity-filter',
      {
        entities: home.batteries,
        state_filter: [{ operator: '<', value: LOW_BATTERY }],
        card: { type: 'entities', title: 'Low batteries' },
        show_empty: true,
      },
      { cols: 12 },
    ),
    doshy(
      'bar',
      {
        entities: rows(home.batteries),
        mode: 'ranking',
        sort: 'asc',
        top: 10,
        max: 100,
        unit: '%',
      },
      { cols: 12, show: SCREEN.notPhone },
    ),
  ]);
}

function appliances(home, { ha, section }) {
  const washer = [
    ...home.list('sensor'),
    ...home.list('binary_sensor'),
    ...home.list('switch'),
  ].filter((id) => WASHER.test(id));
  if (!home.leaks.length && !washer.length) return null;
  return section('Leaks and appliances', 'mdi:washing-machine', [
    ...home.leaks.map((entity) => ha('tile', { entity }, { cols: 6 })),
    washer.length ? ha('entities', { entities: washer }, { cols: 12 }) : null,
  ]);
}

export function maintenanceView(home, c) {
  const { doshy, ha, section } = c;
  const lists = [
    ...top(home.todos, MAX_TODOS).map((entity) => ha('todo-list', { entity }, { cols: 12 })),
    ...home.calendars.slice(0, 1).map((e) => ha('calendar', { entities: [e] }, { cols: 12 })),
  ];
  const watched = [...home.persons, ...home.cameras];
  return viewOf('Maintenance', 'maintenance', 'mdi:wrench-outline', [
    updates(home, c),
    batteries(home, c),
    appliances(home, c),
    home.automations.length
      ? section('Automations', 'mdi:robot-outline', [
          ha(
            'entities',
            { title: 'Automations', entities: top(home.automations, MAX_AUTOMATIONS) },
            { cols: 12 },
          ),
        ])
      : null,
    lists.length ? section('Todo', 'mdi:check-circle-outline', lists, { span: 2 }) : null,
    watched.length
      ? section('Notices', 'mdi:bell-outline', [
          doshy(
            'ticker',
            { notifications: true, check_unavailable: true, entities: watched },
            { cols: 12 },
          ),
        ])
      : null,
  ]);
}
