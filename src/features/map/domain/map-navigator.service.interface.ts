/** Who to show: the person's `person.*` entity and, when their phone gives a position, where it is. */
export type MapPersonTarget = {
  entity: string;
  gps?: { latitude: number; longitude: number; accuracy?: number | null } | null;
};

/** How other features open the Map screen (they never touch its store). */
export interface IMapNavigator {
  /** Shows the Map screen as it was left. */
  open(): void;
  /** Opens the Map on a person: selected in the side panel and centred on their position when they have one. The flight waits for the first data, because the map fits "everything" once. */
  openAtPerson(person: MapPersonTarget): void;
}
