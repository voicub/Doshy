// The Rooms view: one section per room that holds something to show. A room card with explicit ids, a fan or the room's light as buttons when it has a fan, the washing
// machine as a gauge and a state. (Readings over time live in the Climate and energy view; doors and windows in Security.) A room with five or more things is two columns wide on a big screen.
import { fanButton, lightButton, named, roomIcon, washerCards } from './rooms-parts.mjs';

const MAX_TILES = 6;
const WIDE_FROM = 5;

/** What an area holds that is worth a section; null when there is nothing. */
function contents(home, area) {
  const room = home.room(area);
  const fans = room.fans;
  // a room with a fan shows its fan and its first light as a pair of buttons; that light leaves the room card
  const buttonLight = fans.length ? room.lights[0] : null;
  const lights = room.lights.filter((id) => id !== buttonLight);
  const tiles = [...room.plugs, ...room.covers, ...room.climates, ...room.leaks].slice(
    0,
    MAX_TILES,
  );
  const hasWasher = area.ids.some((id) => /washing_machine/.test(id));
  const things =
    lights.length +
    fans.length +
    (buttonLight ? 1 : 0) +
    tiles.length +
    room.scenes.length +
    room.power.length +
    [room.temperature, room.humidity, room.presence].filter(Boolean).length;
  if (!things && !hasWasher) return null;
  return { room, fans, buttonLight, lights, tiles, things: things + (hasWasher ? 1 : 0) };
}

function roomSection(home, c, area) {
  const found = contents(home, area);
  if (!found) return null;
  const { room, fans, buttonLight, lights, tiles, things } = found;
  // a lone button takes the whole row, two or more sit side by side
  const cols = fans.length + (buttonLight ? 1 : 0) === 1 ? 12 : 6;
  const buttons = [
    ...fans.map((fan) => fanButton(c, home, fan, cols)),
    buttonLight && lightButton(c, home, buttonLight, cols),
  ];
  const hasRoomCard =
    room.temperature ||
    room.humidity ||
    room.presence ||
    lights.length ||
    room.scenes.length ||
    tiles.length;
  const card =
    hasRoomCard &&
    c.doshy(
      'room',
      {
        name: area.name,
        icon: roomIcon(area),
        ...(room.temperature ? { temperature: room.temperature } : {}),
        ...(room.humidity ? { humidity: room.humidity } : {}),
        ...(room.presence ? { presence: room.presence } : {}),
        ...(lights.length ? { lights } : {}),
        ...(room.scenes.length ? { scenes: named(home, room.scenes) } : {}),
        ...(tiles.length ? { entities: named(home, tiles) } : {}),
        orb_size: 40,
        show_orb_names: false,
      },
      { cols: 12 },
    );
  return c.section(
    area.name,
    roomIcon(area),
    [...buttons, card, ...washerCards(c, home, area.ids)],
    { span: things >= WIDE_FROM ? 2 : 1 },
  );
}

export function roomsView(home, c) {
  const sections = home.areas.map((area) => roomSection(home, c, area)).filter(Boolean);
  if (!sections.length) return null;
  return {
    title: 'Rooms',
    path: 'rooms',
    icon: 'mdi:floor-plan',
    type: 'sections',
    max_columns: 4,
    dense_section_placement: true,
    sections,
  };
}
