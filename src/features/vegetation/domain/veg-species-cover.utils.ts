import { KIND, TILE, leafCard, lin, norm, tube, type Mesh } from './veg-builder.utils';
import type { Rng, V3 } from '@/core/utils/math-util.utils';
import { UP } from './veg-species-kit.utils';
import { blades } from './veg-species-ground.utils';

export function tuft(m: Mesh, rng: Rng, q: number) {
  blades(m, rng, {
    n: Math.round(9 * q),
    h: 0.3,
    spread: m.level ? 0.19 : 0.12,
    w: 0.05,
    kind: KIND.grass,
    segs: 2,
    arch: 0.8,
    tone: [1, 1, 1],
  }); // the fans of the denser levels are drawn at the full footprint: fit() then leaves their width alone
}

export function clover(m: Mesh, rng: Rng, q: number) {
  m.H = 0.06;
  m.R = 0.3;
  m.flex = 0.5;
  for (let i = 0; i < Math.round(7 * q * (1 + m.level)); i++) {
    const a = rng() * 6.3,
      r = Math.sqrt(rng()) * 0.26;
    const k = 0.75 + 0.3 * rng();
    leafCard(
      m,
      [Math.cos(a) * r, 0.022 + 0.01 * rng(), Math.sin(a) * r],
      norm([(rng() - 0.5) * 0.4, 1, (rng() - 0.5) * 0.4]),
      0.15 + 0.06 * rng(),
      rng() * 6.3,
      {
        tile: TILE.clover,
        tone: [k, k, k],
        kind: KIND.grass,
        r: rng(),
        slot: Math.floor(rng() * 3),
        base: 0.1,
      },
    );
  }
  for (let i = 0; i < 3; i++) {
    const a = rng() * 6.3,
      r = Math.sqrt(rng()) * 0.24;
    leafCard(m, [Math.cos(a) * r, 0.05, Math.sin(a) * r], UP, 0.045, rng() * 6.3, {
      tile: TILE.flower,
      tone: [1.1, 1.1, 1.1],
      kind: KIND.flower,
      r: rng(),
      slot: 2,
      base: 0,
    });
  }
}

export function groundcover(m: Mesh, rng: Rng, q: number) {
  m.H = 0.18;
  m.R = 0.45;
  m.flex = 0.6;
  for (let i = 0; i < Math.round(26 * q * (1 + m.level)); i++) {
    const a = rng() * 6.3,
      r = Math.sqrt(rng()) * 0.42;
    const h = 0.03 + 0.1 * (1 - r / 0.42) * rng();
    const k = 0.7 + 0.35 * rng();
    leafCard(
      m,
      [Math.cos(a) * r, h, Math.sin(a) * r],
      norm([(rng() - 0.5) * 0.5, 1, (rng() - 0.5) * 0.5]),
      0.17 + 0.08 * rng(),
      rng() * 6.3,
      { tile: TILE.small, tone: [k, k, k], kind: KIND.bush, r: rng(), slot: 1, base: 0.2 },
    );
  }
}

export function mushroom(m: Mesh, rng: Rng) {
  m.H = 0.12;
  m.R = 0.07;
  m.flex = 0;
  const stem = lin('#ece6d6'),
    capC = lin(rng() < 0.5 ? '#b8452f' : '#a85a34');
  tube(
    m,
    [
      [0, 0, 0],
      [0.004, 0.05, 0],
      [0, 0.085, 0],
    ],
    [0.016, 0.012, 0.013],
    5,
    stem,
    2,
    { rng },
  );
  for (let i = 0; i < 3; i++) {
    const rr = [0.07, 0.062, 0.03][i],
      y = [0.085, 0.108, 0.12][i];
    for (let s = 0; s < 6; s++) {
      const a0 = (s / 6) * Math.PI * 2,
        a1 = ((s + 1) / 6) * Math.PI * 2;
      if (i === 2) continue;
      const r2 = [0.062, 0.03][i];
      const y2 = [0.108, 0.12][i];
      const p = (r: number, a: number, y: number): V3 => [Math.cos(a) * r, y, Math.sin(a) * r];
      const nrm = (a: number, k: number): V3 =>
        norm([Math.cos(a) * (1 - k), k, Math.sin(a) * (1 - k)]);
      const v = [
        m.vert(p(rr, a0, y), nrm(a0, 0.3), [0.5, 0.5], capC, KIND.mushroom, rng(), 0, [0, y, 0]),
        m.vert(p(rr, a1, y), nrm(a1, 0.3), [0.5, 0.5], capC, KIND.mushroom, rng(), 0, [0, y, 0]),
        m.vert(p(r2, a1, y2), nrm(a1, 0.7), [0.5, 0.5], capC, KIND.mushroom, rng(), 0, [0, y, 0]),
        m.vert(p(r2, a0, y2), nrm(a0, 0.7), [0.5, 0.5], capC, KIND.mushroom, rng(), 0, [0, y, 0]),
      ];
      m.tri(v[0], v[2], v[1]);
      m.tri(v[0], v[3], v[2]);
    }
  }
  const top = m.vert([0, 0.125, 0], UP, [0.5, 0.5], capC, KIND.mushroom, 0.5, 0, [0, 0.1, 0]);
  const ring = Array.from({ length: 6 }, (_, s) =>
    m.vert(
      [Math.cos((s / 6) * 6.2832) * 0.03, 0.12, Math.sin((s / 6) * 6.2832) * 0.03],
      UP,
      [0.5, 0.5],
      capC,
      KIND.mushroom,
      0.5,
      0,
      [0, 0.1, 0],
    ),
  );
  for (let s = 0; s < 6; s++) m.tri(top, ring[s + 1 === 6 ? 0 : s + 1], ring[s]);
}

export function patch(m: Mesh, rng: Rng) {
  m.H = 0.02;
  m.R = 0.5;
  m.flex = 0;
  const c = m.vert([0, 0.012, 0], UP, [0.5, 0.5], lin('#8c7440'), KIND.patch, 0.5, 0, [0, 0, 0]);
  const n = 9;
  const ids = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const r = 0.5 * (0.7 + 0.5 * rng());
    return m.vert(
      [Math.cos(a) * r, 0.012, Math.sin(a) * r * 0.8],
      UP,
      [0.5, 0.5],
      lin('#7a6636'),
      KIND.patch,
      0.5,
      0,
      [0, 0, 0],
    );
  });
  for (let i = 0; i < n; i++) m.tri(c, ids[i], ids[(i + 1) % n]);
}

export function litter(m: Mesh, rng: Rng) {
  m.H = 0.03;
  m.R = 0.2;
  m.flex = 0.3;
  for (let i = 0; i < 4; i++) {
    const a = rng() * 6.3,
      r = Math.sqrt(rng()) * 0.16;
    const k = 0.8 + 0.3 * rng();
    leafCard(
      m,
      [Math.cos(a) * r, 0.012 + 0.008 * i, Math.sin(a) * r],
      norm([(rng() - 0.5) * 0.3, 1, (rng() - 0.5) * 0.3]),
      0.1 + 0.04 * rng(),
      rng() * 6.3,
      {
        tile: TILE.leaf,
        tone: [k, k, k],
        kind: KIND.litter,
        r: (i + rng()) / 4,
        slot: Math.floor(rng() * 3),
        base: 0,
      },
    );
  }
}
