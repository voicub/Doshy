import { parseExplodedParam } from '@/core/lib/exploded.utils';

/**
 * `?embed=1`: Doshy inside another page (the Lovelace card `doshy-card`, or any iframe). Only the 3D scene is shown, nothing is saved.
 * Address parameters (see docs/lovelace-card.md): `embed=1`, `interactive=1` (taps toggle devices), `view=overview | room:<name> | rack | rack:<name>`, `panel=1` (the rack's front elevation beside the 3D view), `exploded=1 | <0..1>` (the house lifted apart, src/core/lib/exploded.utils.ts).
 * `theme=dark|light` is accepted and ignored: the scene is dark either way.
 */

export type EmbedParams = {
  embed: boolean;
  /** taps on devices work, as in the normal 3D view; off: the scene is view-only and the page behind it keeps scrolling */
  interactive: boolean;
  /** the room to show on its own (`view=room:<name>`), or null for the whole plan */
  room: string | null;
  /** a rack to show (`view=rack` is the first rack of the plan, `view=rack:<name>` the one called that): its name, '' for the first; null when the view is not a rack */
  rack: string | null;
  /** the rack's front elevation overlaid next to the 3D view (`panel=1`, rack views only) */
  panel: boolean;
  /** how far the house is lifted apart (`exploded=1` is the remembered amount, `exploded=0.8` that amount): 0..1, 0 = assembled */
  exploded: number;
};

const MAX_ROOM_NAME = 80;
const ROOM_PREFIX = 'room:';
const RACK_PREFIX = 'rack:';

/** Explicit only: an iframe is not enough, the address has to say `embed=1`. */
export function parseEmbed(search: string): EmbedParams {
  const q = new URLSearchParams(search);
  const view = (q.get('view') ?? '').trim();
  const lower = view.toLowerCase();
  const name = lower.startsWith(ROOM_PREFIX)
    ? view.slice(ROOM_PREFIX.length).trim().slice(0, MAX_ROOM_NAME)
    : '';
  const isRack = lower === 'rack' || lower.startsWith(RACK_PREFIX);
  return {
    embed: q.get('embed') === '1',
    interactive: q.get('interactive') === '1',
    room: name || null,
    rack: isRack ? view.slice(RACK_PREFIX.length).trim().slice(0, MAX_ROOM_NAME) : null,
    panel: isRack && q.get('panel') === '1',
    exploded: parseExplodedParam(q.get('exploded')),
  };
}

/** The id of the room called `name` (not case-sensitive, spaces at the ends ignored), or null. Two rooms with the same name: the first. */
export function roomIdByName(
  rooms: readonly { id: string; name: string }[],
  name: string,
): string | null {
  const want = name.trim().toLowerCase();
  return want ? (rooms.find((r) => r.name.trim().toLowerCase() === want)?.id ?? null) : null;
}

/** Is this page an embedded card? A card draws the plan and the states of its devices and nothing else, so the readers of history, forecasts and the like (the ISS, pressure and power history) stay off in it. Browser only: false on the server. */
export const inEmbed = (): boolean =>
  typeof location !== 'undefined' && parseEmbed(location.search).embed;
