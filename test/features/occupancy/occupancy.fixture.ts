// Builders for the occupancy tests: a small plan (three rooms side by side), states and people.
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Item, Opening, Plan, Room, Wall } from '@/features/plans/domain/plan.model';
import type { Resolution } from '@/features/presence/domain/presence.utils';
import {
  defaultOccupancySettings,
  type OccupancySettings,
} from '@/features/occupancy/domain/occupancy.model';
import type { OccupancyInput } from '@/features/occupancy/domain/occupancy.utils';

export const NOW = Date.parse('2026-12-01T12:00:00Z');
export const ago = (ms: number): string => new Date(NOW - ms).toISOString();
export const SEC = 1000;
export const MIN = 60 * SEC;

export const room = (
  id: string,
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
  extra: Partial<Room> = {},
): Room => ({
  id,
  name,
  x,
  y,
  w,
  h,
  floor: 'wood',
  color: '#fff',
  ...extra,
});

export const item = (
  id: string,
  kind: string,
  x: number,
  y: number,
  extra: Partial<Item> = {},
): Item => ({
  id,
  kind,
  x,
  y,
  rot: 0,
  w: 0.1,
  d: 0.1,
  h: 0.1,
  ...extra,
});

export function plan(over: Partial<Plan> = {}): Plan {
  return {
    walls: [],
    openings: [],
    rooms: [
      room('liv', 'Living room', 0, 0, 5, 4),
      room('kit', 'Kitchen', 5, 0, 4, 4),
      room('off', 'Office', 0, 4, 5, 4),
    ],
    items: [],
    ...over,
  };
}

export const wall = (id: string, ax: number, ay: number, bx: number, by: number): Wall =>
  ({ id, a: { x: ax, y: ay }, b: { x: bx, y: by }, style: 'plaster' }) as unknown as Wall;
export const door = (id: string, wallId: string, entity?: string): Opening =>
  ({ id, wallId, t: 0.5, width: 0.9, type: 'door', sill: 0, height: 2.1, entity }) as Opening;

export const st = (
  entity_id: string,
  state: string,
  changed = '',
  attributes: HAState['attributes'] = {},
): HAState => ({
  entity_id,
  state,
  attributes,
  ...(changed ? { last_changed: changed } : {}),
});
export const states = (...l: HAState[]): Record<string, HAState> =>
  Object.fromEntries(l.map((s) => [s.entity_id, s]));

export const person = (
  entity: string,
  name: string,
  over: Partial<Resolution> = {},
): Resolution => ({
  entity,
  name,
  enabled: true,
  home: true,
  source: 'default',
  ...over,
});

export function input(
  over: Partial<OccupancyInput> = {},
  settings: Partial<OccupancySettings> = {},
): OccupancyInput {
  return {
    plan: plan(),
    states: {},
    areas: [],
    entityArea: {},
    resolutions: [],
    settings: { ...defaultOccupancySettings(), ...settings },
    now: NOW,
    ...over,
  };
}
