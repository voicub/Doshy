import { clamp } from '@/features/lovelace/domain/lovelace-format.utils';
import type { Pt } from '@/features/lovelace/domain/lovelace-energy-flow-layout.utils';

// The geometry of the orbit layout: the home in the middle, the sources on the upper half of a ring, the consumers on the lower half, and the colours of the particles that
// circle the ring (one dot per share of the mix, so the ring shows where the energy comes from). Written for the Lovelace cards; nothing is shared with the mobile app. Pure.

export type OrbitInput = {
  width: number;
  minHeight?: number;
  hasSolar: boolean;
  hasGrid: boolean;
  hasBattery: boolean;
  consumers: number;
};

export type OrbitLayout = {
  width: number;
  height: number;
  center: Pt;
  /** radius of the ring the nodes sit on */ ring: number;
  /** radius of the home disc */ homeR: number;
  /** radius of the other discs */ r: number;
  solar: Pt;
  grid: Pt;
  battery: Pt;
  consumers: Pt[];
};

const MAX_SIZE = 560;
const DEG = Math.PI / 180;
/** where the sources sit on the ring, degrees clockwise from the right: grid upper left, solar top, battery upper right */
const SOURCE_ANGLE = { grid: 210, solar: 270, battery: 330 } as const;
const CONSUMER_FROM = 28;
const CONSUMER_TO = 152;

const onRing = (c: Pt, radius: number, deg: number): Pt => ({
  x: c.x + radius * Math.cos(deg * DEG),
  y: c.y + radius * Math.sin(deg * DEG),
});

export function orbitLayout(i: OrbitInput): OrbitLayout {
  const width = Math.max(220, i.width);
  const size = Math.min(width, MAX_SIZE);
  const r0 = clamp(size / 9, 22, 36);
  const ring = size / 2 - r0 - 12;
  const arc = (CONSUMER_TO - CONSUMER_FROM) * DEG * ring;
  const n = i.consumers;
  // as many consumers as fit on the lower arc at full size; more of them shrink, then spread over two rings
  const fit = Math.max(1, Math.floor(arc / (2 * r0 + 6)));
  const r = n > fit ? clamp(arc / Math.min(n, fit * 2) / 2 - 3, 16, r0) : r0;
  const height = Math.max(size, Math.min(i.minHeight ?? 0, size * 1.3));
  const center: Pt = { x: width / 2, y: height / 2 };
  const consumers: Pt[] = Array.from({ length: n }, (_, k) => {
    const t = n === 1 ? 0.5 : k / (n - 1);
    const deg = CONSUMER_FROM + (CONSUMER_TO - CONSUMER_FROM) * t;
    // beyond what fits, every second disc moves to a smaller ring so neighbours do not touch
    const inner = n > fit && k % 2 === 1;
    return onRing(center, inner ? ring * 0.74 : ring, deg);
  });
  return {
    width,
    height,
    center,
    ring,
    homeR: ring * 0.34,
    r,
    solar: onRing(center, ring, SOURCE_ANGLE.solar),
    grid: onRing(center, ring, SOURCE_ANGLE.grid),
    battery: onRing(center, ring, SOURCE_ANGLE.battery),
    consumers,
  };
}

/** Which colour each of `count` orbiting dots has, in proportion to the shares of the mix (shares are watts; zero shares get no dot). */
export function orbitMix(shares: readonly { key: string; w: number }[], count: number): string[] {
  const live = shares.filter((s) => s.w > 0);
  const total = live.reduce((a, s) => a + s.w, 0);
  if (!total || count <= 0) return [];
  const out: string[] = [];
  let acc = 0;
  for (const s of live) {
    acc += (s.w / total) * count;
    while (out.length < Math.round(acc) && out.length < count) out.push(s.key);
  }
  while (out.length < count) out.push(live[live.length - 1].key);
  return out;
}

/** Seconds for one trip round the ring: busier house, faster (between 9 and 36 seconds at normal speed). */
export function orbitSeconds(level: number, steps: number, speed = 1): number {
  const base = clamp(36 - ((level - 1) / Math.max(1, steps - 1)) * 27, 9, 36);
  return +(base / clamp(speed, 0.1, 5)).toFixed(1);
}
