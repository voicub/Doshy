import {
  areaEntityIds,
  findArea,
  groupEntities,
  type AreaGroups,
  type AreaRegistries,
} from '@/features/lovelace/domain/lovelace-home-area.utils';
import type { Hass } from '@/features/lovelace/domain/lovelace-hass.model';

// Keeps the entities of an area for a card that takes an `area:`. Home Assistant swaps `hass.entities`, `hass.devices` and `hass.areas` only when the registries change, so the
// lookup runs only then (not on every state update). `update` says when the answer changed: the card then re-reads its entity list.

type HassWithDevices = Hass & { devices?: AreaRegistries['devices'] };

const NONE: AreaGroups = {
  lights: [],
  temperature: [],
  humidity: [],
  presence: [],
  scenes: [],
  climates: [],
};

export class AreaWatch {
  groups: AreaGroups = NONE;
  name = '';
  private ids: string[] = [];
  private seen: { area?: string; entities?: unknown; devices?: unknown; areas?: unknown } = {};

  /** Look the area up again if the registries or the setting changed. True when the entities of the area are not what they were. */
  update(hass: Hass, area: string | undefined): boolean {
    const h = hass as HassWithDevices;
    const same =
      this.seen.area === area &&
      this.seen.entities === h.entities &&
      this.seen.devices === h.devices &&
      this.seen.areas === h.areas;
    if (same) return false;
    this.seen = { area, entities: h.entities, devices: h.devices, areas: h.areas };
    const reg: AreaRegistries = {
      states: hass.states,
      entities: h.entities,
      devices: h.devices,
      areas: h.areas,
    };
    const ids = areaEntityIds(reg, area);
    this.name = findArea(reg, area)?.name ?? '';
    const changed = ids.join() !== this.ids.join();
    this.ids = ids;
    this.groups = ids.length ? groupEntities(ids, hass.states) : NONE;
    return changed;
  }

  /** every id the area gave */
  get all(): readonly string[] {
    return this.ids;
  }
}
