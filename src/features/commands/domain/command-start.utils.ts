import type { Cmd } from './command.model';

/** Row ids the empty palette suggests: Scenes, Graphics, Climate, Energy and Statistics (the Theme rows are found by typing "theme"). */
export const SUGGESTED_IDS: readonly string[] = [
  'act:scenes',
  'act:graphics',
  'act:climate',
  'act:energy',
  'act:stats',
];
export const MAX_RECENT = 5;
const MAX_ROOMS = 4;

/** Ids of the rows to show again first: the newest at the front, no duplicate, at most five. */
export function pushRecent(recent: readonly string[], id: string): string[] {
  return [id, ...recent.filter((r) => r !== id)].slice(0, MAX_RECENT);
}

/** A row listed under another heading: a new id (a row can show twice) and the group of the heading. */
const under = (c: Cmd, heading: Cmd['group'], prefix: string): Cmd => ({
  ...c,
  id: `${prefix}:${c.id}`,
  group: heading,
});

/**
 * What the palette lists before anything is typed: Recent (the last commands you ran), Suggested and the first rooms, not the 190 rows of the full list (typing searches all of them).
 * Rows that no longer exist are dropped; a row is listed once. `focusRoom` goes first among the rooms.
 */
export function startRows(
  all: readonly Cmd[],
  recent: readonly string[],
  focusRoom: string | null,
): Cmd[] {
  const byId = new Map(all.map((c) => [c.id, c]));
  const pick = (ids: readonly string[]) =>
    ids.flatMap((id) => {
      const c = byId.get(id);
      return c ? [c] : [];
    });
  const recents = pick(recent.slice(0, MAX_RECENT));
  const taken = new Set(recents.map((c) => c.id));
  const suggested = pick(SUGGESTED_IDS).filter((c) => !taken.has(c.id));
  const rooms = all
    .filter((c) => c.group === 'Rooms')
    .sort((a, b) => Number(b.id === `room:${focusRoom}`) - Number(a.id === `room:${focusRoom}`))
    .slice(0, MAX_ROOMS);
  return [
    ...recents.map((c) => under(c, 'Recent', 'recent')),
    ...suggested.map((c) => under(c, 'Suggested', 'sugg')),
    ...rooms,
  ];
}
