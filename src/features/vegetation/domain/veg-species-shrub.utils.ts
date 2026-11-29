import {
  KIND,
  LEVEL_MULT,
  TILE,
  add,
  blob,
  clamp,
  leafCard,
  lin,
  mix3,
  mul,
  noise3,
  norm,
  smooth,
  sphereDirs,
  sub,
  tube,
  type Mesh,
} from './veg-builder.utils';
import type { Rng, V3 } from '@/core/utils/math-util.utils';
import { CARD_SCALE, tileAt, dim, UP, GOLDEN, pick } from './veg-species-kit.utils';

// ---------------------------------------------------------------- shrubs and hedges

export type Shrub = {
  size: V3;
  blobs: number;
  cards: number;
  card: number;
  tile: number;
  kind: number;
  lt: V3;
  slots?: number[];
  flowers?: { n: number; size: number; kind: number; tones: string[]; tile?: number };
  box?: boolean;
  /** atlas tile with this plant's own leaves, used from foliage level 1 on instead of `tile` */
  sprig?: number;
};

export function shrub(m: Mesh, rng: Rng, q: number, o: Shrub) {
  const lv = m.level;
  const [W, H, D] = o.size;
  m.H = H;
  m.R = Math.max(W, D) / 2;
  m.flex = 0.9;
  const tone = (p: V3): V3 => {
    const d = Math.hypot(p[0] / (W / 2), (p[1] - H * 0.45) / (H * 0.6), p[2] / (D / 2));
    const k =
      (0.5 + 0.55 * smooth(0.2, 1.1, d)) *
      (0.8 + 0.35 * smooth(0, H, p[1])) *
      (0.93 + 0.14 * rng());
    return [o.lt[0] * k, o.lt[1] * k, o.lt[2] * k];
  };
  const slots = o.slots ?? [1, 1, 1];
  const places: { c: V3; r: V3 }[] = [];
  for (let i = 0; i < o.blobs; i++) {
    const a = i * GOLDEN + rng(),
      rr = i ? 0.28 + 0.12 * rng() : 0;
    const rx = (W / 2) * (i ? 0.62 : 0.8),
      rz = (D / 2) * (i ? 0.62 : 0.8),
      ry = H * (i ? 0.38 : 0.46);
    places.push({
      c: [Math.cos(a) * rr * W, ry * 0.95 + (i ? 0.02 * H : 0), Math.sin(a) * rr * D],
      r: [rx, ry, rz],
    });
  }
  for (const b of places) {
    blob(
      m,
      b.c,
      [b.r[0] * 0.85, b.r[1] * 0.85, b.r[2] * 0.85],
      {
        detail: lv ? 1 : 0,
        bump: 0.16,
        tone: [0.2, 0.2, 0.2],
        kind: o.kind,
        r: 0.15,
        slot: 1,
        seed: 11,
      },
      (p) => tone(p).map((v) => v * 0.5) as V3,
    );
    sphereDirs(Math.round(o.cards * q * LEVEL_MULT[lv]), rng).forEach((d) => {
      if (d[1] < (lv ? -0.8 : -0.35)) return;
      const jr = lv ? 0.6 + 0.5 * Math.pow(rng(), 0.8) : 1;
      const p: V3 = [
        b.c[0] + d[0] * b.r[0] * jr,
        b.c[1] + d[1] * b.r[1] * jr,
        b.c[2] + d[2] * b.r[2] * jr,
      ];
      const dk = lv ? 0.62 + 0.38 * smooth(0.6, 1.1, jr) : 1;
      leafCard(
        m,
        p,
        norm(mix3(d, UP, 0.25)),
        o.card * CARD_SCALE[lv] * (0.75 + 0.5 * rng()),
        rng() * 6.3,
        {
          tile: tileAt(lv, o.tile, o.sprig ?? m.sprig),
          tone: dim(tone(p), dk),
          kind: o.kind,
          r: rng(),
          slot: pick(slots, rng()),
        },
      );
    });
    if (lv) {
      // woody stems from the ground up into the clump: the bush has a skeleton, not just a leafy bag
      for (let k = 0; k < 2 + lv; k++) {
        const a = rng() * 6.3,
          r0 = 0.05 * W;
        const top = add(b.c, [
          Math.cos(a) * b.r[0] * 0.5,
          b.r[1] * (0.2 + 0.5 * rng()),
          Math.sin(a) * b.r[2] * 0.5,
        ]);
        tube(
          m,
          [
            [Math.cos(a) * r0, -0.02, Math.sin(a) * r0],
            mix3([Math.cos(a) * r0, 0, Math.sin(a) * r0], top, 0.5),
            top,
          ],
          [0.016, 0.011, 0.006],
          4,
          lin('#5a4838'),
          0,
          { rng, rough: 0.2, vScale: 4 },
        );
      }
    }
    if (o.flowers) {
      const f = o.flowers;
      sphereDirs(Math.round(f.n * q * (lv ? Math.pow(LEVEL_MULT[lv], 0.65) : 1)), rng).forEach(
        (d) => {
          if (d[1] < 0) return;
          const p: V3 = [
            b.c[0] + d[0] * b.r[0] * 1.03,
            b.c[1] + d[1] * b.r[1] * 1.03,
            b.c[2] + d[2] * b.r[2] * 1.03,
          ];
          const c = lin(f.tones[Math.floor(rng() * f.tones.length)]);
          const k = 0.85 + 0.3 * rng();
          leafCard(
            m,
            p,
            norm(mix3(d, UP, 0.5)),
            f.size * (lv ? 0.8 : 1) * (0.8 + 0.4 * rng()),
            rng() * 6.3,
            {
              tile: f.tile ?? TILE.flower,
              tone: [c[0] * k, c[1] * k, c[2] * k],
              kind: f.kind,
              r: rng(),
              slot: Math.floor(rng() * 4),
              base: 0.1,
            },
          );
        },
      );
    }
  }
}

/** A clipped hedge: a rounded-box mass with a fringe of leaf cards. Natural size [length, height, depth]. */
export function hedge(m: Mesh, rng: Rng, q: number, size: V3) {
  const [L, H] = size;
  m.H = H;
  m.R = L / 2;
  m.flex = 0.7;
  const tone: HedgeTone = (p) => {
    const k = (0.6 + 0.4 * smooth(0, H, p[1])) * (0.92 + 0.16 * rng());
    return [k, k, k];
  };
  hedgeShell(m, size, tone);
  hedgeFringe(m, rng, q, size, tone);
  if (m.level) hedgeEnds(m, rng, q, size, tone);
}

type HedgeTone = (p: V3) => V3;

/** The clipped body: six faces of a box with its edges rolled by a radius. */
function hedgeShell(m: Mesh, size: V3, tone: HedgeTone) {
  const [L, H, D] = size;
  const rad = Math.min(H, D) * 0.3;
  const half: V3 = [L / 2 - rad, H / 2 - rad, D / 2 - rad];
  const divs = 3;
  const faces: [number, V3, V3][] = [
    [0, [0, 1, 0], [0, 0, 1]],
    [1, [0, 0, 1], [1, 0, 0]],
    [2, [1, 0, 0], [0, 1, 0]],
  ];
  const cy = H / 2;
  for (const [axis, u, v] of faces) {
    for (const sgn of [-1, 1]) {
      const ids: number[][] = [];
      for (let i = 0; i <= divs; i++) {
        const row: number[] = [];
        for (let j = 0; j <= divs; j++) {
          const a = (i / divs) * 2 - 1,
            b = (j / divs) * 2 - 1;
          const nv: V3 = [0, 0, 0];
          nv[axis] = sgn;
          const raw: V3 = add(add(mul(u, a), mul(v, b)), nv);
          const P: V3 = [raw[0] * (L / 2), raw[1] * (H / 2), raw[2] * (D / 2)];
          const inner: V3 = [
            clamp(P[0], -half[0], half[0]),
            clamp(P[1], -half[1], half[1]),
            clamp(P[2], -half[2], half[2]),
          ];
          const dir = norm(sub(P, inner));
          const k = 1 + 0.07 * (noise3(raw[0] * 2.2 + L, raw[1] * 2.2, raw[2] * 2.2, 9) - 0.5) * 2;
          const p: V3 = [
            inner[0] + dir[0] * rad * k,
            cy + inner[1] + dir[1] * rad * k,
            inner[2] + dir[2] * rad * k,
          ];
          const t = tone(p);
          row.push(
            m.vert(
              p,
              dir,
              [0.5, 0.5],
              [t[0] * 0.55, t[1] * 0.55, t[2] * 0.55],
              KIND.hedge,
              0.1,
              1,
              [0, cy, 0],
            ),
          );
        }
        ids.push(row);
      }
      for (let i = 0; i < divs; i++) {
        for (let j = 0; j < divs; j++) {
          const [a, b, c, d] = [ids[i][j], ids[i + 1][j], ids[i + 1][j + 1], ids[i][j + 1]];
          if (sgn > 0) {
            m.tri(a, b, c);
            m.tri(a, c, d);
          } else {
            m.tri(a, c, b);
            m.tri(a, d, c);
          }
        }
      }
    }
  }
}

/** Leaf fringe over the whole surface. */
function hedgeFringe(m: Mesh, rng: Rng, q: number, size: V3, tone: HedgeTone) {
  const lv = m.level;
  const [L, H, D] = size;
  const n = Math.round(L * 62 * q * LEVEL_MULT[lv]);
  for (let i = 0; i < n; i++) {
    const x = (rng() - 0.5) * L,
      z = (rng() - 0.5) * D;
    const topside = rng() < 0.4;
    let p: V3, nrm: V3;
    let dk = 1; // leaves set a little into the clipped surface are darker
    if (topside) {
      p = [x, H * (lv ? 0.9 + 0.17 * rng() : 0.97 + 0.05 * rng()), z * 0.8];
      nrm = norm([(rng() - 0.5) * 0.5, 1, (rng() - 0.5) * 0.5]);
    } else {
      const s = rng() < 0.5 ? -1 : 1;
      const dp = lv ? rng() : 1;
      dk = lv ? 0.65 + 0.35 * dp : 1;
      p = [x, H * (0.1 + 0.85 * rng()), s * D * 0.5 * (lv ? 0.9 + 0.14 * dp : 1.02)];
      nrm = norm([(rng() - 0.5) * 0.3, 0.15, s]);
    }
    leafCard(m, p, nrm, 0.32 * CARD_SCALE[lv] * (0.75 + 0.5 * rng()), rng() * 6.3, {
      tile: lv ? TILE.boxwood : TILE.small,
      tone: dim(tone(p), dk),
      kind: KIND.hedge,
      r: rng(),
      slot: Math.floor(rng() * 3),
    });
  }
}

/** The two short ends of the hedge are clipped leaf walls as well (denser levels only). */
function hedgeEnds(m: Mesh, rng: Rng, q: number, size: V3, tone: HedgeTone) {
  const lv = m.level;
  const [L, H, D] = size;
  const ends = Math.round(D * H * 2 * 28 * LEVEL_MULT[lv] * q);
  for (let i = 0; i < ends; i++) {
    const s = i % 2 ? -1 : 1,
      dp = rng();
    const p: V3 = [
      s * L * 0.5 * (0.9 + 0.14 * dp),
      H * (0.1 + 0.88 * rng()),
      (rng() - 0.5) * D * 0.8,
    ];
    const t = tone(p),
      dk = 0.65 + 0.35 * dp;
    leafCard(
      m,
      p,
      norm([s, 0.15, (rng() - 0.5) * 0.3]),
      0.32 * CARD_SCALE[lv] * (0.75 + 0.5 * rng()),
      rng() * 6.3,
      {
        tile: TILE.boxwood,
        tone: [t[0] * dk, t[1] * dk, t[2] * dk],
        kind: KIND.hedge,
        r: rng(),
        slot: Math.floor(rng() * 3),
      },
    );
  }
}
