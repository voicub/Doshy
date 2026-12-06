// The one list of layers the Layers sheet offers: the heat maps on the floors, the live layers over the rooms and the registered overlay layers, in sections.
// Pure: keys, sections, labels and the section a registered layer belongs to. The stores that hold each kind are switched by `use-layer-choice.ts`.
import { HEAT_METRICS, METRICS, type HeatMetric } from '@/features/live/domain/heatmap.utils';
import { LIVE_LAYERS } from '@/features/live/application/live-layer.store';
import type { OverlayGroup } from '@/features/time-machine/application/overlay-layer.registry';

export type LiveLayerId = Exclude<(typeof LIVE_LAYERS)[number], 'off'>;

/** `heat:temperature` (colours on the floors), `live:power` (over the rooms), `overlay:circuits` (a registered layer). The ids inside never change: they are saved. */
export type LayerKey = `heat:${HeatMetric}` | `live:${LiveLayerId}` | `overlay:${string}`;

export type LayerSection = 'climate' | 'people' | 'energy' | 'analysis';
export const SECTIONS: readonly { id: LayerSection; label: string }[] = [
  { id: 'climate', label: 'Climate' },
  { id: 'people', label: 'People' },
  { id: 'energy', label: 'Energy and utilities' },
  { id: 'analysis', label: 'Analysis' },
];

export type StaticLayer = { key: LayerKey; label: string; hint: string; section: LayerSection };

const LIVE_LAYER_ROWS: Record<LiveLayerId, Omit<StaticLayer, 'key'>> = {
  heat: {
    label: 'Room temperature',
    hint: 'Each room glows and shows its temperature',
    section: 'climate',
  },
  humidity: {
    label: 'Room humidity',
    hint: 'Each room glows and shows its humidity',
    section: 'climate',
  },
  presence: {
    label: 'Presence',
    hint: 'A glow and a figure in the rooms with someone in them',
    section: 'people',
  },
  power: {
    label: 'Power',
    hint: 'Watts in each room and the power lines of the house',
    section: 'energy',
  },
  pipes: {
    label: 'Pipes',
    hint: 'Every water and gas pipe, also the hidden ones',
    section: 'energy',
  },
};

const HEAT_HINT: Record<HeatMetric, string> = {
  temperature: 'Colours on the floors from your sensors',
  humidity: 'Dry and damp places, from your sensors',
  co2: 'Where the air is stale',
  light: 'Where it is dark',
  noise: 'Where it is loud',
};

/** The heat maps, then the live layers: the rows that need no registered layer. In list order. */
export const STATIC_LAYERS: readonly StaticLayer[] = [
  ...HEAT_METRICS.map((m): StaticLayer => ({
    key: `heat:${m}`,
    label: METRICS[m].label,
    hint: HEAT_HINT[m],
    section: 'climate',
  })),
  ...LIVE_LAYERS.filter((l): l is LiveLayerId => l !== 'off').map((l): StaticLayer => ({
    key: `live:${l}`,
    ...LIVE_LAYER_ROWS[l],
  })),
];

/** The sections a registered layer is shown under: by its own id where the plan names it, else by its registry group (hidden layers are energy and utilities). */
const OVERLAY_SECTION: Record<string, LayerSection> = {
  wifi: 'energy',
  'heat-leaks': 'analysis',
};
const GROUP_SECTION: Record<OverlayGroup, LayerSection> = {
  analysis: 'analysis',
  infrastructure: 'energy',
  people: 'people',
};
export const overlaySection = (def: { id: string; group: OverlayGroup }): LayerSection =>
  OVERLAY_SECTION[def.id] ?? GROUP_SECTION[def.group];

export const overlayKey = (id: string): LayerKey => `overlay:${id}`;

/** The key's kind and the id after the colon. */
export function parseLayerKey(key: LayerKey): { kind: 'heat' | 'live' | 'overlay'; id: string } {
  const i = key.indexOf(':');
  return { kind: key.slice(0, i) as 'heat' | 'live' | 'overlay', id: key.slice(i + 1) };
}

/** The line under the Climate list while a heat map has no sensor behind it. */
export const HEAT_MAPS_NEED_SENSORS =
  'A greyed map has no sensor yet: link one to a room or a piece of furniture in Link mode.';
