import { expect, test } from 'vitest';
import { SERVICES_SPEC } from '@/features/lovelace/domain/doshy-services.spec';
import { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import type { HassEntity, HassStates } from '@/features/lovelace/domain/lovelace-hass.model';
import { serviceGroups } from '@/features/lovelace/domain/lovelace-services-groups.utils';
import {
  servicesHtml,
  type ServicesLayout,
} from '@/features/lovelace/presentation/services-view.utils';

const NOW = Date.parse('2026-06-01T12:00:00Z');
const ent = (id: string, state: string, attributes: Record<string, unknown> = {}): HassEntity => ({
  entity_id: id,
  state,
  attributes,
});
const states: HassStates = Object.fromEntries(
  [
    ent('binary_sensor.docker', 'on', { friendly_name: 'Docker <b>' }),
    ent('binary_sensor.win', 'off', { friendly_name: 'Windows' }),
    ent('binary_sensor.gone', 'unavailable', { friendly_name: 'Gone' }),
    ent('sensor.docker_cpu', '12', { unit_of_measurement: '%' }),
    ent('sensor.docker_up', '86400', { unit_of_measurement: 's' }),
    ent('sensor.win_cpu', 'unavailable'),
    ent('update.docker', 'on'),
  ].map((e) => [e.entity_id, e]),
);
const groups = [
  {
    name: 'Thor',
    icon: 'mdi:server',
    items: [
      {
        entity: 'binary_sensor.docker',
        cpu: 'sensor.docker_cpu',
        uptime: 'sensor.docker_up',
        update: 'update.docker',
        kind: 'container',
      },
      { entity: 'binary_sensor.win', cpu: 'sensor.win_cpu', kind: 'vm' },
    ],
  },
  { name: 'Odin', items: [{ entity: 'binary_sensor.gone' }] },
];

function render(
  layout: ServicesLayout,
  extra: Record<string, unknown> = {},
  width = 390,
  where = groups,
): string {
  const cfg = { type: 'custom:doshy-services', ...extra };
  const ctx = new CardContext(cfg, states, SERVICES_SPEC, {
    stateIcon: false,
    jinja: new Map(),
    wanted: new Map(),
  });
  return servicesHtml(ctx, serviceGroups(where, states, {}, NOW), {
    layout,
    title: typeof extra.name === 'string' ? extra.name : undefined,
    summary: extra.show_summary !== false,
    columns: 0,
    width,
  });
}

test('the list says what runs in words, with the row actions bound by position', () => {
  const html = render('list', { name: 'Services' });
  expect(html).toContain('Services');
  expect(html).toContain('1 of 3 running');
  expect(html).toContain('1 stopped');
  expect(html).toContain('1 unavailable');
  expect(html).toContain('1 update available');
  expect(html).toContain('>Running<');
  expect(html).toContain('>Stopped<');
  expect(html).toContain('>Unavailable<');
  expect(html).toContain('data-act="row-0"');
  expect(html).toContain('data-act="row-2"');
  expect(html).toContain('data-entity="binary_sensor.win"');
  expect(html).toContain(
    'aria-label="Docker &lt;b&gt;, Container, Running, Update available, CPU 12%, Uptime 1d 0h"',
  );
});

test('names from the entity are escaped', () => {
  expect(render('list')).not.toContain('Docker <b>');
});

test('a service whose sensors all report nothing shows no readings, a live one shows its bar', () => {
  const html = render('list');
  const win = html.slice(html.indexOf('data-act="row-1"'), html.indexOf('data-act="row-2"'));
  expect(win).not.toContain('sv-read');
  expect(html).toContain('<i style="width:12%">');
  expect(html).toContain('>1d 0h<');
});

test('a narrow card drops the readings below the name', () => {
  expect(render('list', {}, 320)).toContain('sv-row narrow');
  expect(render('list', {}, 800)).not.toContain('narrow');
});

test('the grid draws tiles, with a fixed column count when asked', () => {
  const html = render('grid');
  expect(html).toContain('sv-tile');
  expect(html).not.toContain('sv-grid fixed');
  const ctx = new CardContext({ type: 'custom:doshy-services' }, states, SERVICES_SPEC, {
    stateIcon: false,
    jinja: new Map(),
    wanted: new Map(),
  });
  expect(
    servicesHtml(ctx, serviceGroups(groups, states, {}, NOW), {
      layout: 'grid',
      summary: true,
      columns: 3,
      width: 390,
    }),
  ).toContain('sv-grid fixed" style="--sv-cols:3"');
});

test('a fixed column count is lowered so a tile keeps its width', () => {
  const ctx = new CardContext({ type: 'custom:doshy-services' }, states, SERVICES_SPEC, {
    stateIcon: false,
    jinja: new Map(),
    wanted: new Map(),
  });
  const at = (width: number, columns: number) =>
    servicesHtml(ctx, serviceGroups(groups, states, {}, NOW), {
      layout: 'grid',
      summary: false,
      columns,
      width,
    });
  expect(at(150, 4)).toContain('--sv-cols:1');
  expect(at(390, 6)).toContain('--sv-cols:3');
  expect(at(390, 0)).not.toContain('--sv-cols');
});

test('compact is one dot per service, each with a spoken name and a tip', () => {
  const html = render('compact');
  expect(html.match(/class="sv-dot /g)).toHaveLength(3);
  expect(html).toContain('data-tip="Windows\nStopped"');
  expect(html).not.toContain('sv-row');
});

test('the table has a column per reading some service has, group rows, and a scroll region', () => {
  const html = render('table');
  expect(html).toContain('<th scope="col">CPU</th>');
  expect(html).toContain('<th scope="col">Uptime</th>');
  expect(html).not.toContain('<th scope="col">Memory</th>');
  expect(html).toContain('role="region"');
  expect(html).toContain('colspan="4"');
  expect(html).toContain('data-act="row-0"');
  expect(html).not.toContain('role="button"');
});

test('the summary can be switched off, and a single unnamed group has no heading', () => {
  const html = render('list', { show_summary: false }, 390, [
    { items: [{ entity: 'binary_sensor.docker' }] } as never,
  ]);
  expect(html).not.toContain('sv-head');
  expect(html).not.toContain('sv-gh');
});

test('an element can be hidden: the status dot, the readings, the update chip', () => {
  const html = render('list', {
    elements: { led: { visible: false }, reading: { visible: false }, update: { visible: false } },
  });
  expect(html).not.toContain('class="sv-led"');
  expect(html).not.toContain('sv-read"');
  expect(html).not.toContain('sv-upd');
});
