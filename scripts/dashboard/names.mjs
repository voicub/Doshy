// Short readable names for labels: a node of the flow diagram has room for about 16 characters, a maintenance row says which room it is in.

/** "Washing Machine Current Power" becomes "Washing Machine": whole words are kept while they fit. */
export function shortName(name) {
  const words = name.replace(/\s+(current\s+)?(power|energy)$/i, '').split(/\s+/);
  let out = words[0];
  for (const w of words.slice(1)) if (`${out} ${w}`.length <= 16) out += ` ${w}`;
  return out;
}

/** "Washing Machine Current Power" becomes "Washing Machine" (no length limit). */
export const deviceName = (name) =>
  name.replace(/\s+(current\s+)?(power|energy)$/i, '').trim() || name;

/** "Bathroom: Flood water leak": the name of an entity with its room in front (the room's own name is not said twice). With no room: the name alone, or after `fallback` ("House: UPS battery"). */
export function labelled(home, id, fallback = null) {
  const room = home.roomOf(id);
  const name = home.name(id);
  if (!room) return fallback ? `${fallback}: ${name}` : name;
  const rest = name.toLowerCase().startsWith(room.name.toLowerCase())
    ? name.slice(room.name.length).trim()
    : name;
  const own = rest || name;
  return `${room.name}: ${own.charAt(0).toUpperCase()}${own.slice(1)}`;
}

/** Ids grouped by room in room order, rooms with nothing left out, then the ones with no room: `[{ room: name | null, ids }]`. */
export function byRoom(home, ids) {
  const groups = home.areas.map((a) => ({
    room: a.name,
    ids: ids.filter((id) => home.roomOf(id)?.id === a.id),
  }));
  groups.push({ room: null, ids: ids.filter((id) => !home.roomOf(id)) });
  return groups.filter((g) => g.ids.length);
}
