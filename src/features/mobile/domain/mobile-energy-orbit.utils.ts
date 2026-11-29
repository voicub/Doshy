// The Orbit look of the Energy flow card: the home is a big core in the middle and the sources that exist sit as orbs on a circle around it. It returns the
// same Layout the flow diagram uses, so the lines (pathOfEdge) and their motion are shared. Pure: no React.
import type { SourceKey } from '@/features/energy/domain/energy.utils';
import type { Layout } from '@/features/mobile/domain/mobile-energy.utils';

const ORDER: SourceKey[] = ['solar', 'grid', 'battery', 'ev'];
const W = 320;
const H = 340;
/** Distance from the core's centre to the middle of an orb. */
export const ORBIT_RADIUS = 100;

/** The first orb sits at the top; the others follow clockwise, evenly spread (so one, two, three or four sources all look balanced). */
export function orbitLayout(present: readonly SourceKey[]): Layout & { radius: number } {
  const ids = ORDER.filter((k) => present.includes(k));
  const centre = { x: W / 2, y: H / 2 };
  const slots = Object.fromEntries(
    ORDER.map((k) => {
      const i = ids.indexOf(k);
      const a = (-90 + (360 / Math.max(1, ids.length)) * Math.max(0, i)) * (Math.PI / 180);
      const x = Math.round((centre.x + Math.cos(a) * ORBIT_RADIUS) * 10) / 10;
      const y = Math.round((centre.y + Math.sin(a) * ORBIT_RADIUS) * 10) / 10;
      // the label goes on the outer side so it never sits on the line to the core
      return [k, { x, y, label: y < centre.y - 1 ? 'above' : 'below' }];
    }),
  ) as Layout['slots'];
  return { w: W, h: H, centre, centreR: 50, nodeR: 28, slots, radius: ORBIT_RADIUS };
}
