import { expect, test } from 'vitest';
import { SERVICES_SPEC } from '@/features/lovelace/domain/doshy-services.spec';
import { validateConfig } from '@/features/lovelace/domain/lovelace-schema.utils';

const cfg = (extra: Record<string, unknown>) => ({ type: 'custom:doshy-services', ...extra });

test('a full config of a homelab has no problems', () => {
  expect(
    validateConfig(
      SERVICES_SPEC,
      cfg({
        name: 'Services',
        layout: 'table',
        show: ['cpu', 'memory', 'disk', 'uptime'],
        show_summary: true,
        down_first: true,
        sort: 'name',
        columns: 3,
        groups: [
          {
            name: 'Thor',
            icon: 'mdi:desktop-tower',
            items: [
              {
                entity: 'binary_sensor.docker_status',
                name: 'Docker',
                kind: 'container',
                cpu: 'sensor.docker_cpu_usage',
                memory: 'sensor.docker_memory_usage',
                disk: 'sensor.docker_disk_usage',
                uptime: 'sensor.docker_uptime',
                update: 'update.docker',
                icon: 'mdi:docker',
                tap_action: { action: 'more-info' },
                hold_action: { action: 'navigate', navigation_path: '/homelab' },
              },
              'binary_sensor.zoraxy_status',
            ],
          },
        ],
        elements: { row: { radius: 8 }, led: { size: 12 }, bar: { opacity: 0.8 } },
      }),
    ),
  ).toEqual([]);
});

test('a bare card has no problems: it shows how to add services', () => {
  expect(validateConfig(SERVICES_SPEC, cfg({}))).toEqual([]);
});

test('wrong values name the key to fix, down into the rows', () => {
  expect(validateConfig(SERVICES_SPEC, cfg({ layout: 'sideways' }))[0]).toMatch(
    /"layout" must be one of: list, grid, compact, table/,
  );
  expect(validateConfig(SERVICES_SPEC, cfg({ show: ['cpu', 'gpu'] }))[0]).toMatch(/"show"/);
  expect(validateConfig(SERVICES_SPEC, cfg({ groups: 'Thor' }))[0]).toMatch(
    /"groups" must be a list/,
  );
  expect(
    validateConfig(SERVICES_SPEC, cfg({ groups: [{ name: 'Thor', items: 'docker' }] }))[0],
  ).toMatch(/"groups" row 1: "items" must be a list/);
  expect(
    validateConfig(SERVICES_SPEC, cfg({ groups: [{ items: [{ name: 'no entity' }] }] })),
  ).toEqual(['"groups" row 1: "items" row 1: "entity" is required (Status entity).']);
  expect(
    validateConfig(SERVICES_SPEC, cfg({ groups: [{ items: [{ entity: 'Docker' }] }] }))[0],
  ).toMatch(/"entity" must be an entity id/);
  expect(
    validateConfig(
      SERVICES_SPEC,
      cfg({ groups: [{ items: [{ entity: 'switch.a', kind: 'robot' }] }] }),
    )[0],
  ).toMatch(/"kind" must be one of: vm, container, app, service, storage/);
});

test('an unknown element is refused and the valid ones are named', () => {
  expect(validateConfig(SERVICES_SPEC, cfg({ elements: { cpu: { color: 'red' } } }))[0]).toMatch(
    /Unknown element "cpu".*title, summary, group, row, icon, name, status, led, reading, bar, update, card/,
  );
});

test('the card has no stub entities of its own (the element builds the stub from real states)', () => {
  expect(SERVICES_SPEC.stub).toEqual({});
  expect(SERVICES_SPEC.grid).toMatchObject({ columns: 12, minColumns: 6 });
});
