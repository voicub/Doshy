import { grassClump } from './veg-grass.utils';
import {
  KIND,
  TILE,
  add,
  blob,
  card,
  clamp,
  cross,
  leafCard,
  lin,
  mix3,
  mul,
  noise3,
  norm,
  ribbon,
  smooth,
  tube,
  type Mesh,
} from './veg-builder.utils';
import type { Rng, V3 } from '@/core/utils/math-util.utils';
import { UP, GOLDEN } from './veg-species-kit.utils';

// ---------------------------------------------------------------- ground layer

/** Arching blades from one point: ornamental grass, lawn tufts, reeds. */
export function blades(
  m: Mesh,
  rng: Rng,
  o: {
    n: number;
    h: number;
    spread: number;
    w: number;
    kind: number;
    segs: number;
    arch: number;
    tone: V3;
    cat?: boolean;
    plume?: boolean;
  },
) {
  m.H = o.h;
  m.R = o.spread;
  m.flex = 1.4;
  const lv = m.level;
  if (lv) {
    grassClump(m, rng, {
      n: Math.round(o.n * (1 + lv)),
      h: o.h,
      spread: o.spread,
      w: o.w,
      arch: o.arch,
      tone: o.tone,
    }); // fans of fine tapered blades: no hollow centre
  } else {
    for (let i = 0; i < o.n; i++) {
      const a = (i / o.n) * Math.PI * 2 * 2.3 + rng() * 0.5;
      const out: V3 = [Math.cos(a), 0, Math.sin(a)];
      const h = o.h * (0.55 + 0.45 * rng()),
        sp = o.spread * (0.2 + 0.8 * rng()) * (1 - 0.2 * (h / o.h));
      const base: V3 = [out[0] * 0.03, 0, out[2] * 0.03];
      const pts: V3[] = Array.from({ length: o.segs + 1 }, (_, s) => {
        const t = s / o.segs;
        return add(
          base,
          add(mul(out, sp * Math.pow(t, 1 + o.arch)), [
            0,
            h * (t - 0.35 * Math.pow(t, 3) * o.arch),
            0,
          ]),
        );
      });
      const k = 0.75 + 0.3 * rng();
      const w = o.w * (0.8 + 0.4 * rng());
      ribbon(
        m,
        pts,
        pts.map((_, s) => w * (1 - 0.8 * Math.pow(s / o.segs, 1.5))),
        norm(cross(UP, out)),
        norm(add(mul(out, 0.3), UP)),
        {
          tile: TILE.blade,
          tone: [o.tone[0] * k, o.tone[1] * k, o.tone[2] * k],
          kind: o.kind,
          r: rng(),
          slot: Math.floor(rng() * 3),
          base: 0.35,
          swT: (t) => 0.2 + 1.6 * t * t,
        },
      );
    }
  }
  if (o.cat) {
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + rng();
      const x = Math.cos(a) * 0.1,
        z = Math.sin(a) * 0.1,
        h = o.h * (0.75 + 0.2 * rng());
      tube(
        m,
        [
          [x, 0, z],
          [x, h * 0.78, z],
          [x, h * 0.8, z],
        ],
        [0.006, 0.006, 0.005],
        3,
        lin('#4a3a26'),
        2,
        { rng },
      );
      tube(
        m,
        [
          [x, h * 0.74, z],
          [x, h * 0.84, z],
          [x, h * 0.95, z],
        ],
        [0.022, 0.026, 0.01],
        5,
        lin('#5a3a22'),
        2,
        { rng },
      );
    }
  }
}

export function fern(m: Mesh, rng: Rng, q: number) {
  m.H = 0.55;
  m.R = 0.4;
  m.flex = 1.2;
  const n = Math.round(10 * q * (1 + 0.7 * m.level));
  for (let i = 0; i < n; i++) {
    const a = i * GOLDEN + rng() * 0.2;
    const out: V3 = [Math.cos(a), 0, Math.sin(a)];
    const L = 0.38 + 0.2 * rng(),
      lift = 0.6 + 0.5 * rng();
    const pts: V3[] = [0, 1, 2, 3, 4].map((s) => {
      const t = s / 4;
      return add([0, 0.02, 0], add(mul(out, L * t), [0, lift * L * t * (1 - t * 0.9) + 0.05, 0]));
    });
    const k = 0.75 + 0.3 * rng();
    ribbon(
      m,
      pts,
      [0.05, 0.2, 0.24, 0.18, 0.05],
      norm(cross(UP, out)),
      norm(add(UP, mul(out, 0.3))),
      {
        tile: TILE.fern,
        tone: [k, k, k],
        kind: KIND.bush,
        r: rng(),
        slot: 1,
        base: 0.3,
        swT: (t) => 0.4 + 1.4 * t,
      },
    );
  }
}

export function bamboo(m: Mesh, rng: Rng, q: number) {
  m.H = 3.6;
  m.R = 0.6;
  m.flex = 1.2;
  const bark = lin('#8a9a4a');
  const n = Math.round(7 * (q < 1 ? 0.7 : 1));
  for (let i = 0; i < n; i++) {
    const a = i * GOLDEN,
      r0 = 0.1 + 0.25 * rng();
    const h = 2.6 + 1.0 * rng(),
      lean = 0.15 + 0.25 * rng();
    const out: V3 = [Math.cos(a), 0, Math.sin(a)];
    const pts: V3[] = [0, 1, 2, 3, 4].map((s) => {
      const t = s / 4;
      return add([out[0] * r0, -0.03 + h * t, out[2] * r0], mul(out, lean * t * t));
    });
    tube(m, pts, [0.028, 0.026, 0.024, 0.021, 0.015], 4, bark, 2, { rng, vScale: 4 });
    for (let c = 0; c < 6 * q; c++) {
      const t = 0.45 + 0.55 * (c / 6);
      const base = mix3(
        pts[Math.floor(t * 4)],
        pts[Math.min(4, Math.floor(t * 4) + 1)],
        (t * 4) % 1,
      );
      const d = norm(add(mul([Math.cos(a + c * 2.1), 0, Math.sin(a + c * 2.1)], 1), [0, -0.1, 0]));
      const nrm = norm(add(d, [0, 0.7, 0]));
      const k = 0.8 + 0.3 * rng();
      ribbon(
        m,
        [base, add(base, mul(d, 0.28)), add(add(base, mul(d, 0.52)), [0, -0.12, 0])],
        [0.03, 0.2, 0.03],
        norm(cross(UP, d)),
        nrm,
        {
          tile: TILE.narrow,
          tone: [k, k, k],
          kind: KIND.conifer,
          r: rng(),
          slot: Math.floor(rng() * 3),
          base: 0.2,
          swT: (s) => 0.8 + s,
        },
      );
    }
  }
}

/** A single flowering plant: stems with heads, and a few leaf blades. */
export function flowerPlant(
  m: Mesh,
  rng: Rng,
  o: {
    n: number;
    h: number;
    spread: number;
    head: number;
    tile: number;
    tones: string[];
    rise: boolean;
    spike?: boolean;
  },
) {
  m.H = o.h;
  m.R = o.spread;
  m.flex = 1.3;
  const stem = lin('#4f8a3a');
  for (let i = 0; i < o.n; i++) {
    const a = i * GOLDEN + rng(),
      r0 = o.spread * 0.7 * Math.sqrt((i + 0.5) / o.n);
    const x = Math.cos(a) * r0,
      z = Math.sin(a) * r0;
    const h = o.h * (0.65 + 0.35 * rng());
    const bend: V3 = [Math.cos(a) * 0.05 * h, 0, Math.sin(a) * 0.05 * h];
    const top = add([x, h, z], mul(bend, 2));
    tube(m, [[x, 0, z], add([x, h * 0.55, z], bend), top], [0.008, 0.006, 0.005], 3, stem, 2, {
      rng,
      r: rng(),
    });
    const c = lin(o.tones[Math.floor(rng() * o.tones.length)]);
    const k = 0.85 + 0.3 * rng();
    const tone: V3 = [c[0] * k, c[1] * k, c[2] * k];
    if (o.spike) {
      card(
        m,
        add(top, [0, o.head * 0.4, 0]),
        [o.head * 0.28, 0, 0],
        [0, o.head * 0.6, 0],
        [0.2, 0.2, 1],
        { tile: TILE.spike, tone, kind: KIND.bloom, r: rng(), slot: 0, base: 0.1 },
      );
      card(
        m,
        add(top, [0, o.head * 0.4, 0]),
        [0, 0, o.head * 0.28],
        [0, o.head * 0.6, 0],
        [1, 0.2, 0.2],
        { tile: TILE.spike, tone, kind: KIND.bloom, r: rng(), slot: 0, base: 0.1 },
      );
    } else {
      const tilt = norm([Math.cos(a) * 0.35, 1, Math.sin(a) * 0.35]);
      leafCard(m, add(top, mul(tilt, o.head * 0.15)), tilt, o.head, rng() * 6.3, {
        tile: o.tile,
        tone,
        kind: KIND.bloom,
        r: rng(),
        slot: 0,
        base: 0.05,
      });
    }
    if (i % 2 === 0) {
      const d: V3 = [Math.cos(a), 0, Math.sin(a)];
      const kk = 0.8 + 0.3 * rng();
      ribbon(
        m,
        [
          [x, 0.02, z],
          add([x, h * 0.28, z], mul(d, h * 0.22)),
          add([x, h * 0.4, z], mul(d, h * 0.45)),
        ],
        [0.01, 0.07, 0.02],
        norm(cross(UP, d)),
        norm(add(UP, d)),
        {
          tile: TILE.blade,
          tone: [kk, kk, kk],
          kind: KIND.stem,
          r: rng(),
          slot: 0,
          base: 0.3,
          swT: (t) => 0.3 + t,
        },
      );
    }
  }
}

/** A raised bed of mixed flowers. Natural size [1.2, 0.4, 0.5]. */
export function bed(m: Mesh, rng: Rng, q: number, mixKind: number) {
  m.H = 0.4;
  m.R = 0.6;
  m.flex = 1.2;
  const soil = lin(m.level ? '#85684c' : '#3a2c22'); // the denser tiers show a lighter, mulched soil: a black slab reads as a hole in the lawn
  blob(m, [0, 0.03, 0], [0.58, 0.07, 0.24], {
    detail: 1,
    bump: 0.08,
    tone: soil,
    kind: KIND.rock,
    r: 0,
    slot: 0,
    seed: 13,
  });
  const n = Math.round(20 * q * (1 + 0.6 * m.level));
  for (let i = 0; i < n; i++) {
    const x = (rng() - 0.5) * 1.05,
      z = (rng() - 0.5) * 0.42,
      h = 0.2 + 0.2 * rng();
    const k = (mixKind + i) % 4;
    const base: V3 = [x, 0.08, z];
    const stem = lin('#4f8a3a');
    tube(
      m,
      [base, add(base, [0.01, h * 0.5, 0]), add(base, [0.02, h, 0.01])],
      [0.006, 0.005, 0.004],
      3,
      stem,
      2,
      { rng, r: rng() },
    );
    // colour comes from the palette's four flower slots (spring pink, summer yellow ...) so the bed follows the season
    const tint = 0.85 + 0.3 * rng();
    const head: V3 = add(base, [0.02, h, 0.01]);
    if (k === 2) {
      card(m, add(head, [0, 0.06, 0]), [0.025, 0, 0], [0, 0.07, 0], [0.2, 0.2, 1], {
        tile: TILE.spike,
        tone: [tint, tint, tint],
        kind: KIND.flower,
        r: rng(),
        slot: k,
        base: 0.1,
      });
      card(m, add(head, [0, 0.06, 0]), [0, 0, 0.025], [0, 0.07, 0], [1, 0.2, 0.2], {
        tile: TILE.spike,
        tone: [tint, tint, tint],
        kind: KIND.flower,
        r: rng(),
        slot: k,
        base: 0.1,
      });
    } else {
      leafCard(
        m,
        add(head, [0, 0.02, 0]),
        norm([(rng() - 0.5) * 0.4, 1, (rng() - 0.5) * 0.4]),
        0.17 + 0.07 * rng(),
        rng() * 6.3,
        {
          tile: k === 1 ? TILE.tulip : TILE.flower,
          tone: [tint, tint, tint],
          kind: KIND.flower,
          r: rng(),
          slot: rng() < 0.5 ? k : Math.floor(rng() * 4),
          base: 0.05,
        },
      );
    }
  }
  // leaf rosettes
  for (let i = 0; i < 16 * q * (1 + 0.6 * m.level); i++) {
    const x = (rng() - 0.5) * 1.05,
      z = (rng() - 0.5) * 0.42;
    const a = rng() * 6.3,
      d: V3 = [Math.cos(a), 0, Math.sin(a)];
    const base: V3 = [x, 0.05, z];
    const k = 0.8 + 0.3 * rng();
    ribbon(
      m,
      [base, add(add(base, mul(d, 0.14)), [0, 0.12, 0]), add(add(base, mul(d, 0.3)), [0, 0.07, 0])],
      [0.04, 0.2, 0.04],
      norm(cross(UP, d)),
      norm(add(UP, d)),
      m.level
        ? {
            tile: TILE.blade,
            tone: [k, k, k],
            kind: KIND.grass,
            r: rng(),
            slot: Math.floor(rng() * 3),
            base: 0.3,
            swT: (t) => 0.3 + t,
          }
        : {
            tile: TILE.blade,
            tone: [k, k, k],
            kind: KIND.stem,
            r: rng(),
            slot: 0,
            base: 0.3,
            swT: (t) => 0.3 + t,
          },
    ); // foliage of the denser tiers stays through autumn and winter (straw, then snow), the bed is never bare soil
  }
}

export function rock(m: Mesh, rng: Rng, size: V3, moss: number) {
  m.H = size[1];
  m.R = size[0] / 2;
  m.flex = 0;
  const grey = lin(['#7d7f80', '#9a9a94', '#6a6c70'][Math.floor(rng() * 3)]);
  const mossC = lin('#3f6a2c');
  blob(
    m,
    [0, size[1] * 0.36, 0],
    [size[0] * 0.5, size[1] * 0.46, size[2] * 0.5],
    {
      detail: 1,
      bump: 0.22,
      tone: grey,
      kind: KIND.rock,
      r: 0,
      slot: 0,
      seed: Math.floor(rng() * 90),
    },
    (p) => {
      const up =
        smooth(0.35, 0.8, p[1] / size[1]) * moss * (0.5 + noise3(p[0] * 5, p[1] * 5, p[2] * 5, 4));
      const k = 0.85 + 0.3 * noise3(p[0] * 7, p[1] * 7, p[2] * 7, 8);
      return mix3([grey[0] * k, grey[1] * k, grey[2] * k], mossC, clamp(up));
    },
  );
}
