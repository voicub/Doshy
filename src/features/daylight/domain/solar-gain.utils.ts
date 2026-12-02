// How much sun power gets through each room's windows, hour by hour. Reuses the day-lighting sun and ray code. Pure: no React, no clock (the day is an argument).
//
// Model and where it is rough:
//  * only windows count (a glazed door, the roof and the walls are ignored); every window of an indoor root room that faces the outside, frosted ones included;
//  * glass area = opening width * height * 0.8 (frame factor); the glass is sampled on a 3 x 3 grid of its cell centres, each point nudged 1 cm out of the wall on the outdoor side;
//  * the sun is taken at the middle of every 20 minute slice of the clock day while it is above the horizon; an hour's value is the mean of its three slices;
//  * a sample is sunlit when `sunReaches` (walls, ceilings and roof overhang, neighbours) lets the ray through; the sunlit share of the nine points shades the direct beam;
//  * the beam only counts when the sun is in front of the glass: cos(incidence) = cos(elevation) * (horizontal sun direction . outward wall normal), zero when negative;
//  * clear sky beam (Meinel): DNI = 900 * 0.7^(AM^0.678) W/m2, AM = 1 / sin(elevation) capped at 38; cloud cuts the beam by (1 - 0.85 * cloud);
//  * diffuse on the vertical glass = (max(0.1 * DNI, 80 * sin(elevation)) + 0.5 * cloud * DNI) * 0.5 (it sees half the sky); not shaded, no ground or wall reflection;
//  * transmitted power = glass area * (direct + diffuse) * g value * blinds factor; no angle dependence of the g value, no inner reveal shading, no air node here (see overheat.utils.ts).
import { levelIdOf, elevationOf } from '@/features/plans/domain/levels.utils';
import { isOutdoorFloor } from '@/features/polyhaven/domain/materials.utils';
import { servedOnLevel } from '@/features/thermal/domain/opening-room.utils';
import { planSun, sunAt, type Place, type SunDir } from './daylight.utils';
import { roomRects } from './daylight-run.utils';
import { relevantPanels, sunReaches, type Panel, type SunScene } from './daylight-ray.utils';
import type { Opening, Plan, Room } from '@/features/plans/domain/plan.model';

export type WindowGain = {
  openingId: string;
  roomId: string;
  area: number;
  /** 24 W, mean power in that clock hour */
  hourly: number[];
  peak: number;
  kwh: number;
};
export type RoomGain = {
  roomId: string;
  roomName: string;
  floorArea: number;
  /** W summed over its windows */
  hourly: number[];
  kwh: number;
  peak: number;
  peakHour: number;
  windows: WindowGain[];
  wattsPerM2Peak: number;
};

const SLICE_MIN = 20;
const SLICES_PER_HOUR = 60 / SLICE_MIN;
const FRAME_FACTOR = 0.8;
const GRID = 3;
const NUDGE = 0.01;
const MAX_AIR_MASS = 38;
const RAD = Math.PI / 180;
const MIN_ROOM_AREA = 1;

/** Clear sky beam irradiance (W/m2) at an elevation in degrees. */
function clearBeam(elevationDeg: number): number {
  const airMass = Math.min(MAX_AIR_MASS, 1 / Math.sin(elevationDeg * RAD));
  return 900 * 0.7 ** (airMass ** 0.678);
}

type Glass = {
  points: [number, number, number][];
  nx: number;
  ny: number;
  cx: number;
  cy: number;
  cz: number;
  r: number;
};

/** The sample points of a window's glass and the outward normal of its wall (away from the room the window serves). */
function glassOf(plan: Plan, o: Opening, room: Room): Glass | null {
  const wall = plan.walls.find((w) => w.id === o.wallId);
  if (!wall) return null;
  const dx = wall.b.x - wall.a.x;
  const dy = wall.b.y - wall.a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return null;
  const ex = dx / len;
  const ey = dy / len;
  const mx = wall.a.x + dx * o.t;
  const my = wall.a.y + dy * o.t;
  const toward = (room.x + room.w / 2 - mx) * -ey + (room.y + room.h / 2 - my) * ex;
  const side = toward > 0 ? -1 : 1; // the normal (-ey, ex) points at the room when `toward` is positive
  const nx = -ey * side;
  const ny = ex * side;
  const z0 = elevationOf(plan, levelIdOf(plan, wall)) + o.sill;
  const points: [number, number, number][] = [];
  for (let i = 0; i < GRID; i++) {
    for (let j = 0; j < GRID; j++) {
      const along = ((i + 0.5) / GRID - 0.5) * o.width;
      points.push([
        mx + ex * along + nx * NUDGE,
        my + ey * along + ny * NUDGE,
        z0 + (o.height * (j + 0.5)) / GRID,
      ]);
    }
  }
  return {
    points,
    nx,
    ny,
    cx: mx,
    cy: my,
    cz: z0 + o.height / 2,
    r: Math.hypot(o.width, o.height) / 2,
  };
}

/** Panels that can shade any sample point: the union of the lists for the lowest and the highest point (the height pruning is one-sided each way). */
function panelsFor(scene: SunScene, g: Glass, sun: SunDir): Panel[] {
  const lo = relevantPanels(scene.panels, g.cx, g.cy, g.r, g.points[0][2], sun);
  const hi = relevantPanels(scene.panels, g.cx, g.cy, g.r, g.points[GRID - 1][2], sun);
  return [...new Set([...lo, ...hi])];
}

type Args = {
  plan: Plan;
  scene: SunScene;
  place: Place;
  year: number;
  doy: number;
  offsetMin: number;
  /** 24 */
  cloud: number[];
  glassG: number;
  blinds?: (openingId: string, hour: number) => number;
};

/** Mean W through one window in each clock hour. */
function windowHourly(o: Opening, g: Glass, a: Args): number[] {
  const out = Array.from({ length: 24 }, () => 0);
  const area = o.width * o.height * FRAME_FACTOR;
  for (let slice = 0; slice < 24 * SLICES_PER_HOUR; slice++) {
    const minute = slice * SLICE_MIN + SLICE_MIN / 2;
    const sun = sunAt(a.place, a.year, a.doy, minute / 60, a.offsetMin);
    if (sun.elevation <= 0) continue;
    const hour = Math.floor(minute / 60);
    const cloud = a.cloud[hour] ?? 0;
    const dir = planSun(sun.azimuth, sun.elevation, a.plan.bearing ?? 0);
    const dni = clearBeam(sun.elevation);
    const diffuse =
      (Math.max(0.1 * dni, 80 * Math.sin(sun.elevation * RAD)) + 0.5 * cloud * dni) * 0.5;
    const cosInc = Math.max(0, (dir.ux * g.nx + dir.uy * g.ny) * Math.cos(sun.elevation * RAD));
    let lit = 0;
    if (cosInc > 0) {
      const panels = panelsFor(a.scene, g, dir);
      lit =
        g.points.filter(([x, y, z]) => sunReaches(panels, a.scene.slabs, x, y, z, dir)).length /
        g.points.length;
    }
    const direct = dni * cosInc * lit * (1 - cloud * 0.85);
    const blind = a.blinds?.(o.id, hour) ?? 1;
    out[hour] += (area * (direct + diffuse) * a.glassG * blind) / SLICES_PER_HOUR;
  }
  return out;
}

const sum = (xs: readonly number[]) => xs.reduce((s, v) => s + v, 0);

function peakOf(hourly: readonly number[]): { peak: number; peakHour: number } {
  const peak = Math.max(...hourly);
  return { peak, peakHour: hourly.indexOf(peak) };
}

/** Per indoor root room: the solar power its windows let in, by clock hour. Rooms without windows are listed with zeros. */
export function solarGains(args: Args): RoomGain[] {
  const { plan } = args;
  const rooms = plan.rooms.filter((r) => !r.parent && !isOutdoorFloor(r.floor));
  const result: RoomGain[] = [];
  for (const room of rooms) {
    const floorArea = sum(roomRects(plan.rooms, room).map((r) => r.w * r.h));
    if (floorArea < MIN_ROOM_AREA) continue;
    const windows: WindowGain[] = [];
    for (const o of plan.openings) {
      if (o.type !== 'window') continue;
      const served = servedOnLevel(plan, o);
      if (!served.exterior || served.rooms[0]?.id !== room.id) continue;
      const g = glassOf(plan, o, room);
      if (!g) continue;
      const hourly = windowHourly(o, g, args);
      windows.push({
        openingId: o.id,
        roomId: room.id,
        area: o.width * o.height * FRAME_FACTOR,
        hourly,
        peak: Math.max(...hourly),
        kwh: sum(hourly) / 1000,
      });
    }
    const hourly = Array.from({ length: 24 }, (_, h) => sum(windows.map((w) => w.hourly[h])));
    const { peak, peakHour } = peakOf(hourly);
    result.push({
      roomId: room.id,
      roomName: room.name,
      floorArea,
      hourly,
      kwh: sum(hourly) / 1000,
      peak,
      peakHour,
      windows,
      wattsPerM2Peak: peak / floorArea,
    });
  }
  return result;
}
