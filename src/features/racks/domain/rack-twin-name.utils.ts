// How Twin health names a rack's own links in a sentence: "PDU 1 in Main rack" for a piece of equipment, "The door of Main rack" for a door contact. Pure.
import type { Item } from '@/features/plans/domain/plan.model';
import { gearName } from './rack-names.utils';

/** The subject of a finding about a link on a rack or on a piece mounted in one; undefined for any other item (the twin names those by room). */
export function rackSubject(
  items: readonly Item[],
  itemId: string,
  own: 'door' | 'light' | undefined,
): string | undefined {
  const item = items.find((i) => i.id === itemId);
  if (!item) return undefined;
  if (own) return `The ${own} of ${gearName(item)}`;
  if (!item.mount) return undefined;
  const rack = items.find((i) => i.id === item.mount?.rack);
  return `${gearName(item)} in ${rack ? gearName(rack) : 'a rack'}`;
}
