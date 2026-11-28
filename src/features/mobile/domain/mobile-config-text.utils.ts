import type { MobileCard, MobileSummary } from './mobile-dashboard.model';
import { MOBILE_CARDS, cardOption, parseShortcut } from './mobile-cards.utils';
import { embedOf } from './mobile-tabs.utils';

/** What a card shows, in a few plain words, for its row in the configurator. */
export function cardSummary(
  card: Pick<MobileCard, 'kind' | 'entities' | 'roomIds' | 'options'>,
): string {
  const spec = MOBILE_CARDS[card.kind];
  if (card.kind === 'note') return String(cardOption(card, 'text') || 'Empty note').slice(0, 60);
  if (spec.needs === 'none') return spec.label;
  if (card.kind === 'embed')
    return embedOf(card) ? 'Shows another dashboard' : 'Pick a dashboard to show';
  const n = spec.needs === 'entities' ? (card.entities?.length ?? 0) : (card.roomIds?.length ?? 0);
  if (n === 0) return spec.emptyMeans ? `Shows ${spec.emptyMeans}` : 'Nothing picked yet';
  const unit = spec.needs === 'entities' ? 'device' : spec.needs === 'links' ? 'button' : 'room';
  return `${n} ${unit}${n === 1 ? '' : 's'}`;
}

/** One id turned on or off in an ordered list: ticking appends, so the order you tick is the order they show. */
export const toggled = (list: readonly string[], id: string): string[] =>
  list.includes(id) ? list.filter((v) => v !== id) : [...list, id];

export type ShortcutTarget = { token: string; label: string };

/**
 * What a Shortcuts card can point at: the 3D home, the map, every other mobile dashboard, every room. A target the card already holds that no longer exists
 * (a deleted dashboard, a removed room) is listed last so it can be unticked; anything that is not a shortcut token is dropped.
 */
export function shortcutTargets(o: {
  selfId: number;
  others: readonly Pick<MobileSummary, 'id' | 'name'>[];
  rooms: readonly { id: string; name: string }[];
  chosen: readonly string[];
}): ShortcutTarget[] {
  const targets: ShortcutTarget[] = [
    { token: 'home', label: 'The 3D home' },
    { token: 'map', label: 'The map' },
    ...o.others
      .filter((d) => d.id !== o.selfId)
      .map((d) => ({ token: `mobile:${d.id}`, label: `Dashboard: ${d.name}` })),
    ...o.rooms.map((r) => ({ token: `room:${r.id}`, label: `Room: ${r.name}` })),
  ];
  const known = new Set(targets.map((t) => t.token));
  const stale = o.chosen
    .filter((t) => !known.has(t) && parseShortcut(t) !== null)
    .map((token) => ({ token, label: 'A link that is no longer there' }));
  return [...targets, ...stale];
}
