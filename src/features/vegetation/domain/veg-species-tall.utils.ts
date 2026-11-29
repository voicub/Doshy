import {
  KIND,
  LEVEL_MULT,
  TILE,
  add,
  blob,
  clamp,
  cross,
  leafCard,
  lin,
  mix3,
  mul,
  norm,
  ribbon,
  smooth,
  sphereDirs,
  tube,
  type Mesh,
} from './veg-builder.utils';
import type { Rng, V3 } from '@/core/utils/math-util.utils';
import { CARD_SCALE, SPRAY_MULT, SPRAY_W, tileAt, UP, pick } from './veg-species-kit.utils';

// ---------------------------------------------------------------- columns (poplar, cypress)

export function column(
  m: Mesh,
  rng: Rng,
  q: number,
  size: V3,
  o: {
    blobs: number;
    card: number;
    cards: number;
    tile: number;
    kind: number;
    lt: V3;
    slots: number[];
    bark: string;
    trunkH: number;
    bulge: number;
    sprig?: number;
  },
) {
  const lv = m.level;
  const [W, H] = size;
  m.H = H;
  m.R = W / 2;
  m.flex = 1.0;
  const bark = lin(o.bark);
  tube(
    m,
    [
      [0, -0.05, 0],
      [0.02, o.trunkH * 0.5, 0],
      [0, o.trunkH + 0.3, 0.02],
    ],
    [0.09, 0.065, 0.045],
    lv ? 9 : 5,
    bark,
    0,
    { rng, sub: lv ? 3 : 1 },
  );
  for (let i = 0; i < o.blobs; i++) {
    const t = i / (o.blobs - 1);
    const ry = (H / o.blobs) * 0.95;
    const y = Math.max(o.trunkH * 0.7 + (H - o.trunkH * 0.7 - 0.3) * t, ry * 0.95);
    const prof =
      Math.sin(Math.PI * Math.min(1, 0.2 + 0.85 * t)) * (1 - o.bulge) +
      o.bulge * (1 - Math.abs(t - 0.4) * 1.1);
    const rr = (W / 2) * clamp(prof, 0.3, 1) * (0.95 + 0.1 * rng());
    const c: V3 = [(rng() - 0.5) * 0.12, y, (rng() - 0.5) * 0.12];
    const tone = (p: V3): V3 => {
      const k =
        (0.5 + 0.55 * smooth(0.1, 1, Math.hypot(p[0], p[2]) / (W / 2))) * (0.8 + 0.32 * (p[1] / H));
      return [o.lt[0] * k, o.lt[1] * k, o.lt[2] * k];
    };
    blob(
      m,
      c,
      [rr * 0.7, ry * 0.8, rr * 0.7],
      { detail: 0, bump: 0.08, tone: [0.2, 0.2, 0.2], kind: o.kind, r: 0.15, slot: 0, seed: 7 },
      (p) => tone(p).map((v) => v * 0.55) as V3,
    );
    sphereDirs(Math.round(o.cards * q * LEVEL_MULT[lv]), rng).forEach((d) => {
      const jr = lv ? 0.55 + 0.6 * Math.pow(rng(), 0.8) : 1; // denser levels fill the column's volume, not just its skin
      const p: V3 = [c[0] + d[0] * rr * jr, c[1] + d[1] * ry * jr, c[2] + d[2] * rr * jr];
      const dk = lv ? 0.6 + 0.4 * smooth(0.55, 1.1, jr) : 1;
      const t = tone(p);
      leafCard(
        m,
        p,
        norm(mix3(d, UP, 0.2)),
        o.card * CARD_SCALE[lv] * (0.8 + 0.6 * rng()),
        rng() * 6.3,
        {
          tile: tileAt(lv, o.tile, o.sprig ?? m.sprig),
          tone: [t[0] * dk, t[1] * dk, t[2] * dk],
          kind: o.kind,
          r: rng(),
          slot: pick(o.slots, rng()),
        },
      );
    });
  }
}

// ---------------------------------------------------------------- conifers

export type Spruce = { size: V3; tiers: number; card: number; lt: V3; skirt: number; bark: string };

export function spruce(m: Mesh, rng: Rng, q: number, o: Spruce) {
  const lv = m.level;
  const [W, H] = o.size;
  m.H = H;
  m.R = W / 2;
  m.flex = 0.8;
  const bark = lin(o.bark);
  tube(
    m,
    [
      [0, -0.05, 0],
      [0.02, H * 0.3, 0.01],
      [0, H * 0.65, -0.01],
      [0, H * 0.98, 0],
    ],
    [0.1, 0.075, 0.045, 0.012],
    q < 1 ? 4 : lv ? 9 : 6,
    bark,
    0,
    { rng, vScale: 1.5, sub: lv ? 3 : 1 },
  );
  const K = Math.max(5, Math.round(o.tiers * (q < 1 ? 0.7 : 1)));
  for (let i = 0; i < K; i++) {
    const tf = i / (K - 1);
    const y = H * (0.1 + 0.86 * tf);
    const R = (W / 2) * Math.pow(1 - tf * 0.96, 0.95) * (0.9 + 0.2 * rng());
    const nb = Math.max(
      7,
      Math.round((11 - tf * 3) * (q < 1 ? 0.7 : 1) * (lv ? SPRAY_MULT[lv] : 1)),
    );
    const a0 = rng() * 6.3;
    // dark cone behind the needles so the tier reads as one soft mass
    const cone = 7;
    const ids: number[] = [];
    const apex = m.vert([0, y + R * 0.5, 0], UP, [0.5, 0.5], mul(o.lt, 0.3), KIND.conifer, 0.1, 0, [
      0,
      y,
      0,
    ]);
    for (let s = 0; s < cone; s++) {
      const a = (s / cone) * Math.PI * 2 + a0;
      const rr = R * 0.74 * (0.85 + 0.3 * rng());
      const p: V3 = [Math.cos(a) * rr, y - R * (0.18 + o.skirt * 0.25), Math.sin(a) * rr];
      ids.push(
        m.vert(
          p,
          norm([Math.cos(a), 0.55, Math.sin(a)]),
          [0.5, 0.5],
          mul(o.lt, 0.34),
          KIND.conifer,
          0.1,
          0,
          [0, y, 0],
        ),
      );
    }
    for (let s = 0; s < cone; s++) m.tri(apex, ids[(s + 1) % cone], ids[s]);
    for (let j = 0; j < nb; j++) {
      const upper = j % 2 === 1; // every other branch rides higher and shorter, so the tier has two layers
      const a = a0 + (j / nb) * Math.PI * 2 + (i % 2) * 0.35 + (rng() - 0.5) * 0.3;
      const out: V3 = [Math.cos(a), 0, Math.sin(a)];
      const side = norm(cross(UP, out));
      const L = R * (upper ? 0.7 : 0.95) * (0.9 + 0.2 * rng());
      const droop = (0.22 + o.skirt * 0.3) * (upper ? 0.6 : 1);
      const base: V3 = [0, y + (upper ? R * 0.1 : -R * 0.04), 0];
      const mid = add(base, add(mul(out, L * 0.55), [0, -L * droop * 0.25, 0]));
      const end = add(base, add(mul(out, L), [0, -L * droop, 0]));
      const nrm = norm(add(mul(out, 0.35), [0, 1, 0]));
      const k = (upper ? 0.95 : 0.78) + 0.3 * rng();
      const tone: V3 = [o.lt[0] * k, o.lt[1] * k, o.lt[2] * k];
      const w = Math.min(1.1, 0.3 + L * 0.55) * (o.card / 0.5) * (lv ? SPRAY_W[lv] : 1);
      ribbon(m, [base, mid, end], [w * 0.6, w, w * 0.7], side, nrm, {
        tile: lv ? TILE.spruce : TILE.needle,
        tone,
        kind: KIND.conifer,
        r: rng(),
        slot: Math.floor(rng() * 3),
        base: 0.3,
      });
    }
  }
  // leader tip
  leafCard(m, [0, H * 0.96, 0], UP, 0.3, rng() * 6, {
    tile: lv ? TILE.spruce : TILE.needle,
    tone: mul(o.lt, 0.9),
    kind: KIND.conifer,
    r: 0.1,
    slot: 1,
  });
}

// ---------------------------------------------------------------- palm

export function palm(m: Mesh, rng: Rng, q: number) {
  const lv = m.level;
  m.H = 4.4;
  m.R = 1.6;
  m.flex = 1.3;
  const bark = lin('#7a6648');
  const n = 12;
  const lean = (rng() - 0.5) * 0.7;
  const pts: V3[] = [],
    rad: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push([
      lean * t * t * 1.3 + Math.sin(t * 3) * 0.07,
      -0.04 + t * 3.55,
      0.12 * Math.sin(t * 2.2 + 1) * t,
    ]);
    rad.push((0.11 - 0.03 * t) * (i % 2 ? 0.92 : 1.05) * (i === 0 ? 1.3 : 1));
  }
  tube(m, pts, rad, q < 1 ? 5 : lv ? 11 : 7, bark, 2, { rng, vScale: 2, sub: lv ? 2 : 1 });
  const crown = pts[n];
  const nf = Math.round(15 * (q < 1 ? 0.75 : 1) * (lv ? SPRAY_MULT[lv] : 1));
  for (let f = 0; f < nf; f++) {
    const a = (f / nf) * Math.PI * 2 + rng() * 0.3;
    const out: V3 = [Math.cos(a), 0, Math.sin(a)];
    const L = (1.9 + 0.3 * rng()) * (lv ? 1 - 0.12 * (f % 3) : 1),
      lift = f % 2 ? 0.6 : 1.0 + 0.3 * rng();
    const p: V3[] = [0, 1, 2, 3, 4, 5].map((i) => {
      const t = i / 5;
      return add(
        crown,
        add(mul(out, L * t), [0, lift * L * t * (1 - t * 1.05) * 0.9 + 0.12 * (1 - t), 0]),
      );
    });
    const k = 0.8 + 0.25 * rng();
    ribbon(
      m,
      p,
      [0.12, 0.8, 1.0, 0.9, 0.6, 0.12],
      norm(cross(UP, out)),
      norm(add(UP, mul(out, 0.2))),
      {
        tile: TILE.frond,
        tone: [k, k, k],
        kind: KIND.conifer,
        r: rng(),
        slot: Math.floor(rng() * 3),
        base: 0.2,
        swT: (t) => 0.5 + 1.6 * t,
      },
    );
  }
  // a small cluster of dates under the crown
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05;
    blob(
      m,
      add(crown, [Math.cos(a) * 0.14, -0.14 - (i % 2) * 0.08, Math.sin(a) * 0.14]),
      [0.06, 0.08, 0.06],
      {
        detail: 0,
        bump: 0.05,
        tone: lin('#a0642a'),
        kind: KIND.fruit,
        r: 0.4 + 0.1 * i,
        slot: 0,
        seed: 4,
      },
    );
  }
}
