'use client';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { ExtrudeGeometry, Shape, type Group } from 'three';
import { WALL_CUT_H } from '@/features/plans/domain/geometry.utils';
import { frameColor } from '@/features/plans/domain/openings.utils';
import { BAR, STONE, Slide, barMat, useGlass, type StyleProps } from './opening-parts';
import { Handle, Pane, WinFrame, dims } from '@/features/scene3d/presentation/window-parts';

export function Sliding({ p }: { p: StyleProps }) {
  const glass = useGlass(p.o.tint, p.glow);
  const { w, sill, h, clipped } = dims(p.o, p.cutaway);
  if (h <= BAR) return null;
  const F = frameColor(p.o);
  const iw = w - BAR * 2;
  const sashW = iw / 2 + 0.03; // the sashes overlap a little
  const gh = h - BAR * (clipped ? 1 : 2);
  const cy = sill + BAR + gh / 2;
  const hs = p.sw.h;
  const z = 0.02 * p.inward;
  const fixedX = hs * (iw / 2 - sashW / 2);
  return (
    <group>
      <WinFrame p={p} color={F} />
      <group position={[0, 0, -z]}>
        <Pane
          w={sashW}
          h={gh}
          x={fixedX}
          y={cy}
          glass={glass}
          color={F}
          t={0.035}
          clipped={clipped}
        />
      </group>
      <Slide x={-fixedX} z={z} travel={hs * sashW * 0.9} amount={p.amount} known={p.known}>
        <Pane w={sashW} h={gh} y={cy} glass={glass} color={F} t={0.035} clipped={clipped} />
        <Handle p={[hs * (sashW / 2 - 0.045), sill + h * 0.45, 0.03 * p.inward]} />
      </Slide>
    </group>
  );
}

export function TiltTurn({ p }: { p: StyleProps }) {
  const glass = useGlass(p.o.tint, p.glow);
  const ref = useRef<Group>(null);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    const r = p.inward * (p.known ? p.amount.current : 0) * 0.2; // tilts in at the top; a sensor-less window rests shut
    if (g.rotation.x !== r) g.rotation.x = r;
  });
  const { w, sill, h, clipped } = dims(p.o, p.cutaway);
  if (h <= BAR) return null;
  const F = frameColor(p.o);
  const iw = w - BAR * 2;
  const sh = h - BAR * (clipped ? 1 : 2);
  const hx = -p.sw.h * (iw / 2 - 0.04); // handle opposite the hinge
  return (
    <group>
      <WinFrame p={p} color={F} />
      <group ref={ref} position={[0, sill + BAR, 0]}>
        <Pane
          w={iw}
          h={sh}
          y={sh / 2}
          glass={glass}
          color={F}
          t={0.04}
          d={0.05}
          clipped={clipped}
        />
        <Handle p={[hx, sh * 0.5, 0.035 * p.inward]} s={[0.025, 0.1, 0.02]} />
        <Handle p={[hx, sh * 0.5 + 0.045, 0.02 * p.inward]} s={[0.03, 0.03, 0.02]} />
      </group>
    </group>
  );
}

/** Trapezoid outline of the bay, grown by `ro` on its free edges; y is flipped with the side the bay sticks out to. */

export function trapezoid(w: number, fw: number, d: number, ro: number, inward: 1 | -1) {
  const k = Math.SQRT2;
  const s = new Shape();
  s.moveTo(-w / 2 - ro * k, 0);
  s.lineTo(-fw / 2 + ro * (1 - k), inward * (d + ro));
  s.lineTo(fw / 2 - ro * (1 - k), inward * (d + ro));
  s.lineTo(w / 2 + ro * k, 0);
  s.closePath();
  return new ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false });
}

export function Bay({ p }: { p: StyleProps }) {
  const glass = useGlass(p.o.tint, p.glow);
  const { w, sill, full, h } = dims(p.o, p.cutaway);
  const d = Math.min(0.5, w * 0.22);
  const fw = w - 2 * d;
  const geos = useMemo(
    () => [trapezoid(w, fw, d, 0, p.inward), trapezoid(w, fw, d, 0.05, p.inward)],
    [w, fw, d, p.inward],
  );
  useEffect(() => () => geos.forEach((g) => g.dispose()), [geos]);
  const y0 = sill + 0.05;
  const top = p.cutaway ? Math.min(full + 0.05, WALL_CUT_H) : full + 0.05;
  const ph = top - y0;
  if (h <= BAR || ph <= 0.02) return null;
  const F = frameColor(p.o);
  const clipped = p.cutaway && top < full + 0.05;
  const zo = -p.inward * d;
  const side = (x: number, rot: number) => (
    <group position={[x, 0, zo / 2]} rotation={[0, rot, 0]}>
      <Pane w={d * Math.SQRT2} h={ph} y={y0 + ph / 2} glass={glass} color={F} clipped={clipped} />
    </group>
  );
  return (
    <group>
      <WinFrame p={p} color={F} stone={false} across={false} />
      <mesh
        geometry={geos[0]}
        material={barMat(STONE)}
        position={[0, sill, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        castShadow
      />
      {!p.cutaway && (
        <mesh
          geometry={geos[1]}
          material={barMat(F)}
          position={[0, full + 0.05, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          castShadow
        />
      )}
      <group position={[0, 0, zo]}>
        <Pane w={fw} h={ph} y={y0 + ph / 2} glass={glass} color={F} clipped={clipped} />
      </group>
      {side(-(w + fw) / 4, p.inward * (Math.PI / 4))}
      {side((w + fw) / 4, -p.inward * (Math.PI / 4))}
    </group>
  );
}
