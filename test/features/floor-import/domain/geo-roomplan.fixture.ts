// Synthetic inputs shaped like the real thing: a flat of three rooms in a row as RoomPlan JSON, and a GeoJSON footprint of the same flat.
type Box = { x0: number; z0: number; x1: number; z1: number; label: string };

/** Three rooms side by side: living 5 x 4 m, bedroom 4 x 4 m, bathroom 3 x 4 m. */
export const ROOMS: Box[] = [
  { x0: 0, z0: 0, x1: 5, z1: 4, label: 'livingRoom' },
  { x0: 5, z0: 0, x1: 9, z1: 4, label: 'bedroom' },
  { x0: 9, z0: 0, x1: 12, z1: 4, label: 'bathroom' },
];

/** simd_float4x4 as Swift encodes it: four columns of four. `yaw` turns the right axis on the plan (radians). */
export const columns = (cx: number, cy: number, cz: number, yaw = 0): number[][] => [
  [Math.cos(yaw), 0, Math.sin(yaw), 0],
  [0, 1, 0, 0],
  [-Math.sin(yaw), 0, Math.cos(yaw), 0],
  [cx, cy, cz, 1],
];

export const surface = (
  category: unknown,
  dims: number[],
  cx: number,
  cy: number,
  cz: number,
  yaw = 0,
  extra: object = {},
) => ({
  category,
  confidence: { high: {} },
  dimensions: dims,
  transform: columns(cx, cy, cz, yaw),
  identifier: 'A',
  ...extra,
});

/** Walls round one box: each edge is a wall 2.5 m high with its base at `base`. */
export function boxWalls(b: Box, base = 0) {
  const w = b.x1 - b.x0;
  const d = b.z1 - b.z0;
  const cy = base + 1.25;
  return [
    surface({ wall: {} }, [w, 2.5, 0], b.x0 + w / 2, cy, b.z0),
    surface({ wall: {} }, [w, 2.5, 0], b.x0 + w / 2, cy, b.z1),
    surface({ wall: {} }, [d, 2.5, 0], b.x0, cy, b.z0 + d / 2, Math.PI / 2),
    surface({ wall: {} }, [d, 2.5, 0], b.x1, cy, b.z0 + d / 2, Math.PI / 2),
  ];
}

export function floorOf(b: Box, base = 0) {
  const [w, d] = [b.x1 - b.x0, b.z1 - b.z0];
  const corners = [
    [-w / 2, 0, -d / 2],
    [w / 2, 0, -d / 2],
    [w / 2, 0, d / 2],
    [-w / 2, 0, d / 2],
  ];
  return surface({ floor: {} }, [w, 0.1, d], b.x0 + w / 2, base, b.z0 + d / 2, 0, {
    polygonCorners: corners,
  });
}

/** A whole scanned flat. `base` lifts everything (the scan's world origin is wherever the phone started). */
export function flatRoom(base = 0) {
  return {
    version: 2,
    story: 0,
    walls: ROOMS.flatMap((b) => boxWalls(b, base)),
    doors: [surface({ door: { isOpen: false } }, [0.9, 2, 0], 5, base + 1, 2)],
    windows: [surface({ window: {} }, [1.2, 1.2, 0], 2.5, base + 1.5, 0)],
    openings: [surface({ opening: {} }, [0.8, 2, 0], 9, base + 1, 2)],
    floors: ROOMS.map((b) => floorOf(b, base)),
    objects: [
      surface({ sofa: {} }, [2, 0.8, 0.9], 2.5, base + 0.4, 3.4, Math.PI / 2),
      surface({ bed: {} }, [1.6, 0.5, 2], 7, base + 0.25, 2),
      surface({ dishwasher: {} }, [0.6, 0.85, 0.6], 11, base + 0.43, 0.5),
    ],
    sections: ROOMS.map((b) => ({
      label: { [b.label]: {} },
      center: [(b.x0 + b.x1) / 2, base, (b.z0 + b.z1) / 2],
    })),
  };
}

/** The footprint of the flat as a lon/lat polygon about 12 x 4 m, near Paris. */
export function footprintGeoJson() {
  const [lon0, lat0] = [2.35, 48.85];
  const dLon = 12 / (111320 * Math.cos((lat0 * Math.PI) / 180));
  const dLat = 4 / 110574;
  const ring = [
    [lon0, lat0],
    [lon0 + dLon, lat0],
    [lon0 + dLon, lat0 + dLat],
    [lon0, lat0 + dLat],
    [lon0, lat0],
  ];
  return {
    type: 'Feature',
    properties: { name: 'Flat', layer: 'building' },
    geometry: { type: 'Polygon', coordinates: [ring] },
  };
}
