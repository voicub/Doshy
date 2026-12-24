// Puts the views together, in the order of the tab bar: Home (the whole house), one view per room, then the views of what is house wide (Energy, People, Maintenance) and the
// wall tablet's Kiosk. Every builder gets the home (model.mjs) and the card constructors (cards.mjs) and returns one `type: sections` view, or null when the home has nothing for it.
import { makeCards } from './cards.mjs';
import { energyView } from './view-energy.mjs';
import { homeView } from './view-home.mjs';
import { homelabView } from './view-homelab.mjs';
import { kioskView } from './view-kiosk.mjs';
import { maintenanceView } from './view-maintenance.mjs';
import { peopleView } from './view-people.mjs';
import { roomView } from './view-room.mjs';

/**
 * The whole dashboard as plain data: `{ title, views }`. `opts`: `title`, `look` (a preset id or null), `cards3d` (the iframe cards that show Doshy's 3D home: one for the house, one per
 * room that has a room of the plan), `dashboardPath` (the `url_path` of the dashboard in Home Assistant, which the navigation actions use).
 */
export function buildDashboard(home, opts = {}) {
  const c = {
    ...makeCards({ look: opts.look ?? null, dashboardPath: opts.dashboardPath ?? 'doshy-home' }),
    opts,
  };
  return {
    title: opts.title ?? 'Home',
    views: [
      homeView(home, c),
      // the area the homelab lives in (home.lab) is the Homelab view, built from the registry's devices, not a room page
      ...home.areas.map((area) =>
        home.lab && area.id === home.lab.areaId ? homelabView(home, c) : roomView(home, c, area),
      ),
      energyView(home, c),
      peopleView(home, c),
      maintenanceView(home, c),
      kioskView(home, c),
    ].filter(Boolean),
  };
}
