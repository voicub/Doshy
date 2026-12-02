import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Item, Opening, Plan, Wall, WallStyle } from '@/features/plans/domain/plan.model';

export const item = (
  id: string,
  kind: string,
  x: number,
  y: number,
  extra: Partial<Item> = {},
): Item => ({ id, kind, x, y, rot: 0, w: 0.2, d: 0.2, h: 0.2, ...extra });

export const wall = (
  id: string,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  style: WallStyle = 'plaster',
  level?: string,
): Wall => ({ id, a: { x: ax, y: ay }, b: { x: bx, y: by }, style, ...(level ? { level } : {}) });

export const state = (
  entity_id: string,
  s: string,
  attributes: HAState['attributes'] = {},
): HAState => ({ entity_id, state: s, attributes });

/** A flat of two rooms side by side (kitchen 0..5, lounge 5..10, both 4 m deep) with a brick wall between them at x = 5. */
export const flat = (items: Item[] = [], extra: Partial<Plan> = {}): Plan => ({
  walls: [wall('mid', 5, 0, 5, 4, 'brick')],
  openings: [],
  rooms: [
    { id: 'kit', name: 'Kitchen', x: 0, y: 0, w: 5, h: 4, color: '#fff', floor: 'wood' },
    { id: 'lou', name: 'Lounge', x: 5, y: 0, w: 5, h: 4, color: '#fff', floor: 'wood' },
  ],
  items,
  ...extra,
});

export const door = (wallId: string, t: number, width = 0.9): Opening => ({
  id: `o-${wallId}`,
  wallId,
  t,
  width,
  type: 'door',
  sill: 0,
  height: 2.1,
});
