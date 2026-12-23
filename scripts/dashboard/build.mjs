// Puts the views together: every view builder gets the home (model.mjs) and the card constructors (cards.mjs) and returns one `type: sections` view, or null when the home
// has nothing for it (no cameras: no camera section; no media players: no Media view).
import { makeCards } from './cards.mjs';
import { climateView } from './view-climate.mjs';
import { homeView } from './view-home.mjs';
import { kioskView } from './view-kiosk.mjs';
import { maintenanceView } from './view-maintenance.mjs';
import { mediaView } from './view-media.mjs';
import { peopleView } from './view-people.mjs';
import { roomsView } from './view-rooms.mjs';
import { securityView } from './view-security.mjs';

const VIEWS = [
  homeView,
  roomsView,
  climateView,
  securityView,
  mediaView,
  peopleView,
  maintenanceView,
  kioskView,
];

/** The whole dashboard as plain data: `{ title, views }`. `opts`: `title`, `look` (a preset id or null), `with3d` (adds the 3D home card to the Home view). */
export function buildDashboard(home, opts = {}) {
  const c = { ...makeCards({ look: opts.look ?? null }), opts };
  return {
    title: opts.title ?? 'Home',
    views: VIEWS.map((build) => build(home, c)).filter(Boolean),
  };
}
