// One room as one page: its name, state badges and 3D view, then what you can do in it (lights, scenes, climate, a dehumidifier, fans, covers, plugs, players), then what it measures
// and reports (room-data.mjs). Everything is chosen by what the room holds (the area of the entities, model.mjs), never by a list written for one home.
import { SCREEN, badge, rows, stateNot, top, widen } from './cards.mjs';
import { roomDataSections } from './room-data.mjs';
import { fanButton, humidifierCard, roomIcon, washerCards } from './rooms-parts.mjs';
import { viewOf } from './view-shell.mjs';

const MAX_BADGES = 5;
const PHONE_BADGES = 2;
const MAX_PLAYERS = 4;
// a player that is doing none of these is hidden: the Doshy card's own visibility takes one text per condition, so one condition each
const INACTIVE = ['off', 'unavailable', 'idle', 'standby'];

/** The first section: the room's name with its state badges (fewer on a phone, where a heading has no room for more), a way home and the 3D view. */
function header(home, c, area, r) {
  const { doshy, go, heading, view3d } = c;
  // temperature, humidity, who is there, the alarm, doors and windows, leaks
  const chips = [r.temperature, r.humidity, r.presence, r.alarm, ...r.doors, ...r.leaks]
    .filter(Boolean)
    .slice(0, MAX_BADGES)
    .map((entity) => badge(entity));
  const icon = roomIcon(area);
  const back = doshy(
    'quick',
    {
      items: [{ name: 'Home', icon: 'mdi:home-variant-outline', tap_action: go('home') }],
      layout: 'pills',
    },
    { cols: 12 },
  );
  // one iframe per view, never more: the 3D scene is the heaviest thing a dashboard can hold
  const scene = c.opts.cards3d && area.planRoom ? view3d(`room:${area.planRoom}`) : null;
  return {
    type: 'grid',
    column_span: 2,
    cards: widen(
      [
        heading(area.name, icon, { show: SCREEN.phone }, chips.slice(0, PHONE_BADGES)),
        heading(area.name, icon, { show: SCREEN.notPhone }, chips),
        back,
        scene,
      ].filter(Boolean),
      2,
    ),
  };
}

function lights(home, { doshy, section }, r) {
  const actions = [...r.scenes, ...r.scripts];
  if (!r.lights.length && !actions.length) return null;
  return section('Lights and scenes', 'mdi:lightbulb-group-outline', [
    r.lights.length &&
      doshy(
        'lights',
        { entities: rows(r.lights, home.names), layout: 'orbs', sort: 'on_first', orb_size: 56 },
        { cols: 12 },
      ),
    actions.length &&
      doshy('scenes', { entities: rows(actions, home.names), layout: 'chips' }, { cols: 12 }),
  ]);
}

function players(home, { doshy, ha }, r) {
  if (!r.players.length) return [];
  const active = top(r.players, MAX_PLAYERS).flatMap((entity) => {
    const when = INACTIVE.map((state) => stateNot(entity, state));
    return [
      doshy('media', { entity, layout: 'full' }, { cols: 12, show: SCREEN.notPhone, when }),
      doshy('media', { entity, layout: 'compact' }, { cols: 12, show: SCREEN.phone, when }),
    ];
  });
  return [
    ha('entities', { entities: r.players, show_header_toggle: false }, { cols: 12 }),
    ...active,
  ];
}

/** Climate control: the thermostat and the dehumidifier or humidifier of the room (the ring beside the dial, as the temperature has one). */
function comfort(home, c, r) {
  const cards = [
    ...r.climates.map((entity) =>
      c.doshy('climate', { entity, dial_size: 240 }, { cols: 12, rows: 7 }),
    ),
    ...r.humidifiers.map((id) => humidifierCard(c, home, id, r)),
  ];
  return cards.length ? c.section('Climate control', 'mdi:thermostat', cards) : null;
}

/** Devices: fans, covers, plugs, players and the washing machine of the room. */
function devices(home, c, area, r) {
  const { doshy, section } = c;
  // the plug of a dehumidifier is its own switch: the ring holds it, no second toggle
  const claimed = new Set(r.humidifiers.map((id) => `switch.${id.split('.')[1]}`));
  const plugs = r.plugs.filter((id) => !claimed.has(id));
  const cards = [
    ...r.fans.map((fan) => fanButton(c, home, fan, r.fans.length > 1 ? 6 : 12)),
    r.covers.length && doshy('covers', { entities: r.covers, layout: 'cards' }, { cols: 12 }),
    plugs.length &&
      doshy('quick', { items: rows(plugs, home.names), layout: 'grid', columns: 2 }, { cols: 12 }),
    ...players(home, c, r),
    ...washerCards(c, home, area.ids),
  ].filter(Boolean);
  return cards.length ? section('Devices', 'mdi:power-plug-outline', cards) : null;
}

/** The view of one area (see `home.areas`): its path is the area's slug, so a link to it never changes. */
export function roomView(home, c, area) {
  const r = home.room(area);
  return viewOf(area.name, area.path, roomIcon(area), [
    header(home, c, area, r),
    lights(home, c, r),
    comfort(home, c, r),
    devices(home, c, area, r),
    ...roomDataSections(home, c, area, r),
  ]);
}
