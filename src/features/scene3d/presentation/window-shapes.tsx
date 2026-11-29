'use client';
import { useEffect, useMemo } from 'react';
import { BoxGeometry, MeshPhysicalMaterial, Shape, ShapeGeometry } from 'three';
import { WALL_CUT_H } from '@/features/plans/domain/geometry.utils';
import { frameColor } from '@/features/plans/domain/openings.utils';
import {
  ArchRing,
  BAR,
  Bar,
  Spandrels,
  archRise,
  useGlass,
  type StyleProps,
} from './opening-parts';
import { Sills, WinFrame, dims } from '@/features/scene3d/presentation/window-parts';

export function Arched({ p }: { p: StyleProps }) {
  const glass = useGlass(p.o.tint, p.glow);
  const { w, sill, full } = dims(p.o, p.cutaway);
  const rise = archRise(w, p.o.height);
  const spring = full - rise;
  const lowTop = p.cutaway ? Math.min(spring, WALL_CUT_H) : spring;
  const ry = Math.max(0.01, rise - 0.06);
  const gx = w / 2 - 0.06;
  const bottom = sill + BAR;
  const geo = useMemo(() => {
    const s = new Shape();
    s.moveTo(-gx, bottom - spring);
    s.lineTo(gx, bottom - spring);
    s.lineTo(gx, 0);
    s.absellipse(0, 0, gx, ry, 0, Math.PI, false);
    s.closePath();
    return new ShapeGeometry(s, 24);
  }, [gx, ry, bottom, spring]);
  useEffect(() => () => geo.dispose(), [geo]);
  if (lowTop - sill <= BAR) return null;
  const F = frameColor(p.o);
  const FD = p.thick + 0.02;
  const lh = lowTop - sill;
  const arch = !p.cutaway;
  const gTop = arch ? spring + ry : lowTop;
  return (
    <group>
      {arch && (
        <Spandrels kind="arch" w={w} h={p.o.height} y0={sill} thick={p.thick} tint={p.wallTint} />
      )}
      {arch && (
        <ArchRing
          rx={w / 2}
          ry={rise}
          t={0.06}
          depth={p.thick + 0.03}
          color={F}
          position={[0, spring, 0]}
        />
      )}
      <Bar p={[-w / 2 + BAR / 2, sill + lh / 2, 0]} s={[BAR, lh, FD]} color={F} />
      <Bar p={[w / 2 - BAR / 2, sill + lh / 2, 0]} s={[BAR, lh, FD]} color={F} />
      <Bar p={[0, sill + BAR / 2, 0]} s={[w, BAR, FD]} color={F} />
      <Sills w={w} sill={sill} thick={p.thick} />
      {arch ? (
        <mesh geometry={geo} material={glass} position={[0, spring, 0]} />
      ) : (
        <mesh material={glass} position={[0, (bottom + lowTop) / 2, 0]}>
          <planeGeometry args={[gx * 2, Math.max(0.01, lowTop - bottom)]} />
        </mesh>
      )}
      <Bar p={[0, (bottom + gTop) / 2, 0]} s={[0.03, gTop - bottom, 0.04]} color={F} />
      {spring > bottom && spring <= lowTop && (
        <Bar p={[0, spring, 0]} s={[gx * 2, 0.03, 0.04]} color={F} />
      )}
    </group>
  );
}

export function Round({ p }: { p: StyleProps }) {
  const glass = useGlass(p.o.tint, p.glow);
  const { w, sill } = dims(p.o, p.cutaway);
  const h = p.o.height;
  if (p.cutaway && sill >= WALL_CUT_H) return null;
  const F = frameColor(p.o);
  const r = Math.min(w, h) / 2 - 0.02;
  const cy = sill + h / 2;
  return (
    <group>
      <Spandrels kind="round" w={w} h={h} y0={sill} thick={p.thick} tint={p.wallTint} />
      <group position={[0, cy, 0]}>
        <mesh>
          <torusGeometry args={[r, 0.035, 8, 48]} />
          <meshStandardMaterial color={F} roughness={0.6} />
        </mesh>
        <mesh material={glass}>
          <circleGeometry args={[r, 48]} />
        </mesh>
        <Bar p={[0, 0, 0]} s={[r * 2, 0.02, 0.03]} color={F} />
        <Bar p={[0, 0, 0]} s={[0.02, r * 2, 0.03]} color={F} />
      </group>
    </group>
  );
}

export function GlassBlock({ p }: { p: StyleProps }) {
  const { w, sill, top, h, clipped } = dims(p.o, p.cutaway);
  const bw = 0.03;
  const iw = w - bw * 2;
  const ih = p.o.height - bw * 2;
  let nx = Math.max(1, Math.round(w / 0.2));
  let ny = Math.max(1, Math.round(p.o.height / 0.2));
  if (nx * ny > 220) {
    const k = Math.sqrt((nx * ny) / 220);
    nx = Math.max(1, Math.floor(nx / k));
    ny = Math.max(1, Math.floor(ny / k));
  }
  const cw = iw / nx;
  const ch = ih / ny;
  const depth = Math.min(0.1, p.thick * 0.7);
  const mat = useMemo(
    () =>
      new MeshPhysicalMaterial({
        color: '#cfe3ec',
        transparent: true,
        opacity: 0.5,
        roughness: 0.4,
        metalness: 0,
        reflectivity: 0.5,
        depthWrite: false,
      }),
    [],
  );
  const geo = useMemo(() => new BoxGeometry(cw - 0.012, ch - 0.012, depth), [cw, ch, depth]);
  useEffect(() => () => mat.dispose(), [mat]);
  useEffect(() => () => geo.dispose(), [geo]);
  if (h <= BAR) return null;
  const F = frameColor(p.o);
  const rows = Array.from({ length: ny }, (_, j) => j).filter(
    (j) => sill + bw + (j + 1) * ch <= top + 1e-6,
  );
  const mortarH = clipped ? Math.max(0.01, top - sill - bw) : ih;
  return (
    <group>
      <WinFrame p={p} color={F} bw={bw} />
      <Bar p={[0, sill + bw + mortarH / 2, 0]} s={[iw, mortarH, 0.03]} color="#c9c6c0" />
      {rows.flatMap((j) =>
        Array.from({ length: nx }, (_, i) => (
          <mesh
            key={`${i}-${j}`}
            geometry={geo}
            material={mat}
            position={[-iw / 2 + cw * (i + 0.5), sill + bw + ch * (j + 0.5), 0]}
          />
        )),
      )}
    </group>
  );
}

export function Shopfront({ p }: { p: StyleProps }) {
  const glass = useGlass(p.o.tint, p.glow);
  const { w, sill, full, top, h, clipped } = dims(p.o, p.cutaway);
  if (h <= BAR) return null;
  const F = frameColor(p.o);
  const FD = p.thick + 0.02;
  const iw = w - BAR * 2;
  const riser = Math.min(0.45, h);
  const transomY = full - 0.35;
  const glassBot = sill + riser + 0.03;
  const lowTop = Math.min(transomY - BAR / 2, top);
  const upTop = full - BAR;
  const np = Math.max(1, Math.ceil(w / 1.2));
  const mullTop = clipped ? top : upTop;
  return (
    <group>
      <Bar p={[-w / 2 + BAR / 2, sill + h / 2, 0]} s={[BAR, h, FD]} color={F} />
      <Bar p={[w / 2 - BAR / 2, sill + h / 2, 0]} s={[BAR, h, FD]} color={F} />
      {!clipped && <Bar p={[0, full - BAR / 2, 0]} s={[w, BAR, FD]} color={F} />}
      <Bar p={[0, sill + riser / 2, 0]} s={[iw, riser, FD - 0.02]} color={F} />
      {h > riser + 0.03 && <Bar p={[0, sill + riser + 0.015, 0]} s={[iw, 0.03, FD]} color={F} />}
      {lowTop - glassBot > 0.02 && (
        <mesh material={glass} position={[0, (glassBot + lowTop) / 2, 0]}>
          <planeGeometry args={[iw, lowTop - glassBot]} />
        </mesh>
      )}
      {transomY < top && (
        <>
          <Bar p={[0, transomY, 0]} s={[iw, BAR, FD]} color={F} />
          {upTop - transomY - BAR / 2 > 0.02 && !clipped && (
            <mesh material={glass} position={[0, (transomY + BAR / 2 + upTop) / 2, 0]}>
              <planeGeometry args={[iw, upTop - transomY - BAR / 2]} />
            </mesh>
          )}
        </>
      )}
      {Array.from({ length: np - 1 }, (_, i) => {
        const y0 = sill + riser;
        return (
          <Bar
            key={i}
            p={[-iw / 2 + (iw * (i + 1)) / np, (y0 + mullTop) / 2, 0]}
            s={[0.04, mullTop - y0, 0.06]}
            color={F}
          />
        );
      })}
    </group>
  );
}
