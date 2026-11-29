import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { MaintenanceTask } from '@/features/maintenance/domain/maintenance.utils';
import type { Item, Plan } from '@/features/plans/domain/plan.model';

/** 2026-03-10 12:00 UTC: the clock every maintenance test counts from. */
export const NOW = Date.parse('2026-03-10T12:00:00Z');
export const TODAY = '2026-03-10';
export const HOUR_MS = 3_600_000;

/** A plan with a Kitchen (0..4 x 0..3) and a Hall (4..6 x 0..3), nothing else. */
export const makePlan = (extra: Partial<Plan> = {}): Plan => ({
  walls: [],
  openings: [],
  items: [],
  rooms: [
    { id: 'kit', name: 'Kitchen', x: 0, y: 0, w: 4, h: 3, color: '#fff', floor: 'wood' },
    { id: 'hall', name: 'Hall', x: 4, y: 0, w: 2, h: 3, color: '#fff', floor: 'wood' },
  ],
  ...extra,
});

export const makeTask = (over: Partial<MaintenanceTask> = {}): MaintenanceTask => ({
  id: 't1',
  name: 'Replace the HVAC filter',
  every: 90,
  unit: 'day',
  due: '2026-03-01',
  ...over,
});

export const makeItem = (over: Partial<Item> & { id: string }): Item => ({
  kind: 'lamp',
  x: 1,
  y: 1,
  rot: 0,
  w: 0.3,
  d: 0.3,
  h: 1,
  ...over,
});

/** A Home Assistant state; attributes of any shape, as Home Assistant sends them. */
export const makeState = (
  entity_id: string,
  state: string,
  attributes: Record<string, unknown> = {},
  last_changed?: string,
): HAState => ({
  entity_id,
  state,
  attributes: attributes as HAState['attributes'],
  ...(last_changed ? { last_changed } : {}),
});

export const statesOf = (list: HAState[]): Record<string, HAState> =>
  Object.fromEntries(list.map((s) => [s.entity_id, s]));

export const battery = (entity: string, value: string, extra: Record<string, unknown> = {}) =>
  makeState(entity, value, { device_class: 'battery', unit_of_measurement: '%', ...extra });
