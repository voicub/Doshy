import { injectable } from 'inversify';
import type {
  IMapNavigator,
  MapPersonTarget,
} from '@/features/map/domain/map-navigator.service.interface';
import { useMapUi } from './map.store';

const WAIT_MS = 10_000;
const DEFAULT_RADIUS_M = 150;

/** Opens the Map screen for other features. The map fits "everything" the first time it has data, so a flight to a person waits for that (otherwise it would be undone). */
@injectable()
export class MapNavigator implements IMapNavigator {
  open(): void {
    useMapUi.getState().show();
  }

  openAtPerson(person: MapPersonTarget): void {
    const fly = person.gps
      ? {
          latitude: person.gps.latitude,
          longitude: person.gps.longitude,
          radius: person.gps.accuracy ?? DEFAULT_RADIUS_M,
        }
      : undefined;
    const go = () => useMapUi.getState().actions.select({ kind: 'person', id: person.entity }, fly);
    useMapUi.getState().show();
    if (useMapUi.getState().ready) return go();
    const off = useMapUi.subscribe((s) => {
      if (s.ready) {
        off();
        clearTimeout(timer);
        go();
      }
    });
    const timer = setTimeout(off, WAIT_MS);
  }
}
