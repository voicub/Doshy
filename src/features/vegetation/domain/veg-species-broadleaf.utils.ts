import {
  KIND,
  LEVEL_MULT,
  TILE,
  add,
  blob,
  clamp,
  cross,
  leafCard,
  len,
  lin,
  mix3,
  mul,
  noise3,
  norm,
  ribbon,
  smooth,
  sphereDirs,
  sub,
  tube,
  type Mesh,
} from './veg-builder.utils';
import { rngOf, type Rng, type V3 } from '@/core/utils/math-util.utils';
import { CARD_SCALE, tileAt, UP, GOLDEN, pick, perp } from './veg-species-kit.utils';

// ---------------------------------------------------------------- broadleaf and pad-crowned trees

export type Broad = {
  size: V3;
  trunkH: number;
  trunkR: number;
  /** share of the space above the clear trunk that the leader climbs */
  leader: number;
  limbs: number;
  /** radians from vertical of the lowest limb (upper ones are steeper) */
  limbAng: number;
  limbLen: number;
  /** how much shorter the top limbs are than the bottom ones */
  taper: number;
  kids: number;
  droop: number;
  up: number;
  lean: number;
  blobR: number;
  /** blob height / width */
  flat: number;
  spacing: number;
  cards: number;
  card: number;
  tile: number;
  kind: number;
  lt: V3;
  bark: string;
  barkStyle: number;
  slots: number[];
  twist?: number;
  roots?: number;
  /** atlas tile with this species' own leaves, used from foliage level 1 on instead of `tile` */
  sprig?: number;
  blossom?: { n: number; tone: string; size: number };
  fruit?: { n: number; dia: number; tones: string[] };
  strands?: { n: number; len: number; w: number };
};

type Tip = { p: V3; d: V3 };

type Blob = { c: V3; r: V3; fill?: true };
/** What every phase of a broadleaf tree shares: the mesh, both random streams, the detail factor, the species and the bark colour. */
type BroadCtx = { m: Mesh; rng: Rng; drng: Rng; q: number; o: Broad; bark: V3 };
/** The crown's shading and its atlas-slot choice, both drawing from the main stream. */
type CrownLook = { tone: (p: V3) => V3; slotAt: (p: V3) => number };

export function broadleaf(m: Mesh, rng: Rng, q: number, o: Broad) {
  const lv = m.level;
  // fine decoration (bark roughness, twigs) draws from its own stream so the branching and the crown's silhouette stay the same at every foliage level
  const drng: Rng = lv
    ? rngOf(Math.round(o.size[0] * 1013 + o.size[1] * 77 + o.trunkR * 9001))
    : rng;
  const [W, H] = o.size;
  m.H = H;
  m.R = W / 2;
  m.flex = 1.1;
  const c: BroadCtx = { m, rng, drng, q, o, bark: lin(o.bark) };
  const { tpts, leaderH } = broadTrunk(c);
  const tips = broadLimbs(c, tpts, leaderH);
  const blobs = broadBlobs(c, tips);
  const cc = blobs.reduce<V3>((s, b) => add(s, mul(b.c, 1 / blobs.length)), [0, 0, 0]);
  const rc = blobs.reduce((s, b) => Math.max(s, len(sub(b.c, cc))), 0) + o.blobR;
  const look: CrownLook = {
    tone: (p) => {
      const d = len(sub(p, cc)) / rc;
      const k =
        (0.64 + 0.5 * smooth(0.2, 1, d)) *
        (0.86 + 0.3 * smooth(cc[1] - rc, cc[1] + rc, p[1])) *
        (0.93 + 0.14 * rng());
      return [o.lt[0] * k, o.lt[1] * k, o.lt[2] * k];
    },
    slotAt: (p) =>
      pick(o.slots, clamp(noise3(p[0] * 0.9, p[1] * 0.9, p[2] * 0.9, 3) * 0.7 + rng() * 0.3)),
  };
  for (const b of blobs) blobFoliage(c, b, look);
  if (o.strands) broadStrands(c, o.strands, tips, cc, look);
}

/** Trunk: slight S curve and lean, flared at the foot, plus the root flares. Returns the trunk's centre line. */
function broadTrunk({ m, rng, drng, q, o, bark }: BroadCtx) {
  const lv = m.level;
  const [, H] = o.size;
  const leaderH = o.trunkH + (H - o.trunkH - o.blobR * o.flat) * o.leader;
  const leanA = rng() * Math.PI * 2;
  const leanV: V3 = [Math.cos(leanA) * o.lean, 0, Math.sin(leanA) * o.lean];
  const ys = [-0.05, 0.1, 0.3, 0.55, 0.8, 1].map((t, i) =>
    i === 0 ? -0.05 : i === 1 ? 0.18 : t * leaderH,
  );
  const tpts: V3[] = ys.map((y) => {
    const t = clamp(y / leaderH);
    const sx = Math.sin(t * 5 + leanA) * 0.05 * (o.twist ?? 1);
    return [
      leanV[0] * t * t + sx,
      y,
      leanV[2] * t * t + Math.cos(t * 4 + leanA) * 0.04 * (o.twist ?? 1),
    ];
  });
  const trad = ys.map((y, i) =>
    i === 0
      ? o.trunkR * 1.55
      : i === 1
        ? o.trunkR * 1.12
        : o.trunkR * (1 - 0.68 * clamp(y / leaderH)),
  );
  const sides = q < 1 ? 5 : lv >= 2 ? 11 : lv ? 9 : 7;
  tube(m, tpts, trad, sides, bark, o.barkStyle, {
    rng: drng,
    vScale: 1 / (o.trunkR * 5 + 0.3),
    rough: lv ? 0.2 : 0.14,
    sub: lv ? 3 : 1,
  });
  for (let i = 0; i < (o.roots ?? 4); i++) {
    const a = (i / (o.roots ?? 4)) * Math.PI * 2 + rng();
    const out: V3 = [Math.cos(a), 0, Math.sin(a)];
    tube(
      m,
      [
        add(tpts[0], [0, 0.08, 0]),
        add(tpts[0], add(mul(out, o.trunkR * 2.2), [0, 0.0, 0])),
        add(tpts[0], add(mul(out, o.trunkR * 4), [0, -0.05, 0])),
      ],
      [o.trunkR * 0.7, o.trunkR * 0.42, o.trunkR * 0.2],
      4,
      bark,
      o.barkStyle,
      { rng },
    );
  }
  return { tpts, leaderH };
}

/** The point on the trunk's centre line at height y. */
function trunkAt(tpts: V3[], y: number): V3 {
  for (let i = 0; i < tpts.length - 1; i++)
    if (y <= tpts[i + 1][1])
      return mix3(tpts[i], tpts[i + 1], clamp((y - tpts[i][1]) / (tpts[i + 1][1] - tpts[i][1])));
  return tpts[tpts.length - 1];
}

/** One branch of 2-3 bent segments; depth 1 limbs sprout `kids` twigs. Records the end of every branch in `tips`. */
function growBranch(
  c: BroadCtx,
  tips: Tip[],
  p0: V3,
  d0: V3,
  length: number,
  rad: number,
  depth: number,
) {
  const { m, rng, drng, q, o, bark } = c;
  const lv = m.level;
  const segs = depth === 1 ? 3 : 2;
  const pts: V3[] = [p0],
    radii = [rad];
  let p = p0,
    d = d0;
  for (let s = 1; s <= segs; s++) {
    d = norm(
      add(d, [
        (rng() - 0.5) * 0.5,
        o.up * 0.2 - o.droop * 0.35 * (s / segs) + (rng() - 0.5) * 0.2,
        (rng() - 0.5) * 0.5,
      ]),
    );
    p = add(p, mul(d, length / segs));
    pts.push(p);
    radii.push(rad * (1 - 0.65 * (s / segs)));
  }
  tube(
    m,
    pts,
    radii,
    depth === 1 ? (q < 1 ? 3 : lv ? 7 : 5) : lv && q >= 1 ? 4 : 3,
    bark,
    o.barkStyle,
    { rng: drng, vScale: 1 / (rad * 5 + 0.2), rough: 0.12, sub: lv && depth === 1 ? 2 : 1 },
  );
  tips.push({ p, d });
  if (depth >= 2) return;
  for (let k = 0; k < o.kids; k++) {
    const t = 0.4 + 0.5 * rng();
    const i = Math.min(segs - 1, Math.floor(t * segs)),
      f = t * segs - i;
    const start = mix3(pts[i], pts[i + 1], f);
    const ang = 0.55 + 0.5 * rng();
    const nd = norm(add(mul(d, Math.cos(ang)), mul(perp(d, rng), Math.sin(ang))));
    growBranch(c, tips, start, nd, length * (0.5 + 0.22 * rng()), radii[i] * 0.62, depth + 1);
  }
}

/** Limbs spiral up the trunk (golden angle), steeper and shorter towards the top. Returns every branch end plus the leader's top. */
function broadLimbs(c: BroadCtx, tpts: V3[], leaderH: number): Tip[] {
  const { rng, o } = c;
  const tips: Tip[] = [];
  const top = tpts[tpts.length - 1];
  const y0 = o.trunkH * 0.9,
    y1 = leaderH * 0.92;
  for (let k = 0; k < o.limbs; k++) {
    const f = (k + 0.5) / o.limbs;
    const y = y0 + (y1 - y0) * f;
    const a = k * GOLDEN + rng() * 0.4;
    const ang = o.limbAng * (1 - 0.45 * f) * (0.85 + 0.3 * rng());
    const d: V3 = [Math.sin(ang) * Math.cos(a), Math.cos(ang), Math.sin(ang) * Math.sin(a)];
    growBranch(
      c,
      tips,
      trunkAt(tpts, y),
      d,
      o.limbLen * (1 - o.taper * f) * (0.85 + 0.3 * rng()),
      o.trunkR * (0.62 - 0.25 * f),
      1,
    );
  }
  tips.push({ p: top, d: UP });
  return tips;
}

/** Clumps of foliage at the branch ends, then fillers in the gaps between neighbours so the crown reads as one soft mass. */
function broadBlobs({ rng, o }: BroadCtx, tips: Tip[]): Blob[] {
  const blobs: Blob[] = [];
  const j = () => 0.88 + 0.28 * rng();
  const radii = (k = 1): V3 => [o.blobR * k * j(), o.blobR * k * o.flat * j(), o.blobR * k * j()];
  for (const t of [...tips].sort((a, b) => b.p[1] - a.p[1])) {
    const c = add(t.p, mul(t.d, o.blobR * 0.3));
    if (c[1] < o.trunkH * 0.85 || blobs.some((b) => len(sub(b.c, c)) < o.spacing)) continue;
    blobs.push({ c, r: radii() });
  }
  const tipBlobs = blobs.length;
  for (let k = 0; k < tipBlobs; k += 2) {
    const a = blobs[k],
      b = blobs[(k * 5 + 1 + Math.floor(rng() * 3)) % tipBlobs];
    if (a === b || len(sub(a.c, b.c)) > o.blobR * 3.2) continue;
    blobs.push({
      c: add(mix3(a.c, b.c, 0.5), [(rng() - 0.5) * 0.2, 0.05, (rng() - 0.5) * 0.2]),
      r: radii(0.9),
      fill: true,
    });
  }
  return blobs;
}

/** Everything that sits in one clump: dark core, leaf cards, then the optional blossom, fruit and (denser levels) fine twigs. */
function blobFoliage(c: BroadCtx, b: Blob, look: CrownLook) {
  const { m, o } = c;
  blobCore(c, b, look);
  blobCards(c, b, look);
  if (o.blossom) blobBlossom(c, b, o.blossom);
  if (o.fruit && !b.fill) blobFruit(c, b, o.fruit);
  if (m.level) blobTwigs(c, b);
}

function blobCore({ m, o }: BroadCtx, b: Blob, { tone, slotAt }: CrownLook) {
  const core = m.level ? 0.4 : 0.55; // the dark mass inside a clump; with the denser levels the leaves hide it, so it can be smaller
  blob(
    m,
    b.c,
    [b.r[0] * core, b.r[1] * core, b.r[2] * core],
    {
      detail: 0,
      bump: 0.18,
      tone: [o.lt[0] * 0.34, o.lt[1] * 0.34, o.lt[2] * 0.34],
      kind: o.kind,
      r: 0.15,
      slot: slotAt(b.c),
      seed: 5,
    },
    (p) => {
      const t = tone(p);
      return [t[0] * 0.45, t[1] * 0.45, t[2] * 0.45];
    },
  );
}

function blobCards({ m, rng, q, o }: BroadCtx, b: Blob, { tone, slotAt }: CrownLook) {
  const lv = m.level;
  const cardTile = tileAt(lv, o.tile, o.sprig ?? m.sprig);
  const cs = o.card * CARD_SCALE[lv];
  const n = Math.round(o.cards * q * (b.fill ? 0.6 : 1) * LEVEL_MULT[lv]);
  sphereDirs(n, rng).forEach((d, ci) => {
    if (d[1] < -0.55 && rng() < 0.55) return;
    const inner = !lv && ci % 3 === 2; // a third of the cards sit deeper so the clump has layers
    const j = lv
      ? 0.55 + 0.65 * Math.pow(rng(), 0.8)
      : inner
        ? 0.72 + 0.2 * rng()
        : 1.0 + 0.2 * rng(); // denser levels fill the clump's volume, not just its skin
    const p: V3 = [
      b.c[0] + d[0] * b.r[0] * j,
      b.c[1] + d[1] * b.r[1] * j,
      b.c[2] + d[2] * b.r[2] * j,
    ];
    const nrm = lv
      ? norm(
          add(mix3(d, UP, 0.28), [(rng() - 0.5) * 0.8, (rng() - 0.5) * 0.8, (rng() - 0.5) * 0.8]),
        )
      : norm(mix3(d, UP, 0.28));
    const t = tone(p);
    const dk = lv ? 0.58 + 0.42 * smooth(0.5, 1.1, j) : inner ? 0.7 : 1; // inside the clump it is darker
    leafCard(m, p, nrm, cs * (0.75 + 0.5 * rng()), rng() * Math.PI * 2, {
      tile: cardTile,
      tone: [t[0] * dk, t[1] * dk, t[2] * dk],
      kind: o.kind,
      r: rng(),
      slot: slotAt(p),
    });
  });
}

function blobBlossom({ m, rng, q }: BroadCtx, b: Blob, blossom: NonNullable<Broad['blossom']>) {
  const lv = m.level;
  const bt = lin(blossom.tone);
  sphereDirs(
    Math.round(blossom.n * q * (b.fill ? 0.5 : 1) * (lv ? LEVEL_MULT[lv] * 0.8 : 1)),
    rng,
  ).forEach((d) => {
    if (d[1] < -0.3) return;
    const p: V3 = [
      b.c[0] + d[0] * b.r[0] * 1.02,
      b.c[1] + d[1] * b.r[1] * 1.02,
      b.c[2] + d[2] * b.r[2] * 1.02,
    ];
    const k = 0.8 + 0.3 * rng();
    leafCard(
      m,
      p,
      norm(mix3(d, UP, 0.2)),
      blossom.size * (lv ? 0.75 : 1) * (0.8 + 0.4 * rng()),
      rng() * 6.3,
      {
        tile: TILE.blossom,
        tone: [bt[0] * k, bt[1] * k, bt[2] * k],
        kind: KIND.blossom,
        r: rng(),
        slot: 0,
        base: 0.1,
      },
    );
  });
}

function blobFruit({ m, rng, q }: BroadCtx, b: Blob, fruit: NonNullable<Broad['fruit']>) {
  sphereDirs(Math.round(fruit.n * q), rng).forEach((d) => {
    if (d[1] > 0.6) return;
    const p: V3 = [
      b.c[0] + d[0] * b.r[0] * 0.9,
      b.c[1] + d[1] * b.r[1] * 0.9,
      b.c[2] + d[2] * b.r[2] * 0.9,
    ];
    const ft = lin(fruit.tones[Math.floor(rng() * fruit.tones.length)]);
    blob(m, p, [fruit.dia / 2, fruit.dia / 2, fruit.dia / 2], {
      detail: 0,
      bump: 0.05,
      tone: ft,
      kind: KIND.fruit,
      r: rng(),
      slot: 0,
      seed: 2,
    });
  });
}

/** Fine twigs through the clump: they carry the leaves in summer and are all that is left of the crown in winter. */
function blobTwigs({ m, drng, q, o, bark }: BroadCtx, b: Blob) {
  const nT = Math.round((b.fill ? 1 : 2) * m.level * (q < 1 ? 0.5 : 1));
  for (let k = 0; k < nT; k++) {
    const d = norm([drng() - 0.5, 0.2 + 0.5 * drng(), drng() - 0.5]);
    const from = add(b.c, [
      (drng() - 0.5) * b.r[0] * 0.3,
      (drng() - 0.5) * b.r[1] * 0.2 - 0.06,
      (drng() - 0.5) * b.r[2] * 0.3,
    ]);
    const lenT = 0.45 + 0.45 * drng();
    const to = add(from, [d[0] * b.r[0] * lenT, d[1] * b.r[1] * lenT - 0.04, d[2] * b.r[2] * lenT]);
    const mid = add(mix3(from, to, 0.5), [(drng() - 0.5) * 0.08, 0.03, (drng() - 0.5) * 0.08]);
    tube(m, [from, mid, to], [0.017, 0.011, 0.004], 3, bark, o.barkStyle, {
      rng: drng,
      rough: 0.2,
      vScale: 4,
    });
    // two forks from the middle of the twig, each ending in its own fine tip
    for (let f = 0; f < 2; f++) {
      const side = norm([drng() - 0.5, 0.4 * drng(), drng() - 0.5]);
      const tip = add(mid, [
        side[0] * b.r[0] * 0.55 + (to[0] - mid[0]) * 0.5,
        side[1] * b.r[1] * 0.3 + (to[1] - mid[1]) * 0.5,
        side[2] * b.r[2] * 0.55 + (to[2] - mid[2]) * 0.5,
      ]);
      tube(m, [mid, mix3(mid, tip, 0.55), tip], [0.009, 0.006, 0.0025], 3, bark, o.barkStyle, {
        rng: drng,
        rough: 0.2,
        vScale: 4,
      });
    }
  }
}

/** Hanging strands (willow) from the upper branch ends. */
function broadStrands(
  { m, rng, q, o }: BroadCtx,
  strands: NonNullable<Broad['strands']>,
  tips: Tip[],
  cc: V3,
  { slotAt }: CrownLook,
) {
  const lv = m.level;
  const mult = LEVEL_MULT[lv];
  const { n, len: L, w } = strands;
  for (const t of tips) {
    if (t.p[1] < o.trunkH || t.p[1] > o.size[1] * 0.92) continue;
    for (let s = 0; s < n * q * (lv ? Math.pow(mult, 0.7) : 1); s++) {
      const a = rng() * Math.PI * 2,
        r0 = o.blobR * (0.3 + 0.5 * rng());
      const p0: V3 = [
        t.p[0] + Math.cos(a) * r0,
        t.p[1] + 0.1 - rng() * 0.2,
        t.p[2] + Math.sin(a) * r0,
      ];
      const out = norm([p0[0] - cc[0], 0.001, p0[2] - cc[2]]);
      const l = Math.min(L * (0.6 + 0.5 * rng()), p0[1] - 0.2);
      const pts: V3[] = [0, 1, 2, 3].map((i) =>
        add(p0, [
          out[0] * 0.18 * i * (i + 1) * 0.15,
          -(i / 3) * l,
          out[2] * 0.18 * i * (i + 1) * 0.15,
        ]),
      );
      const k = 0.7 + 0.35 * rng();
      ribbon(m, pts, [w, w * 1.1, w, w * 0.5], norm(cross(UP, out)), norm(add(out, [0, 0.3, 0])), {
        tile: lv ? TILE.strand2 : TILE.strand,
        tone: [o.lt[0] * k, o.lt[1] * k, o.lt[2] * k],
        kind: o.kind,
        r: rng(),
        slot: slotAt(p0),
        base: 0.35,
        flip: true,
        swT: (t2) => 0.8 + 1.4 * t2,
      });
    }
  }
}
