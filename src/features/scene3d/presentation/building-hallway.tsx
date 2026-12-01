'use client';
import { useEffect, useMemo, useRef } from 'react';
import type { Group } from 'three';
import { WALL_CUT_H, WALL_H } from '@/features/plans/domain/geometry.utils';
import {
  HALL_WALL,
  endWallPieces,
  hallwayOf,
  type Hallway,
} from '@/features/plans/domain/hallway.utils';
import { SLAB_T } from '@/features/plans/domain/levels.utils';
import {
  WALLS,
  faceTint,
  wallFaces,
  wallStyleOf,
} from '@/features/polyhaven/domain/materials.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { tiledTexture } from '@/features/garden/domain/textures.utils';
import { useKnobs } from '@/core/lib/quality.store';
import {
  FLOOR_SURFACE,
  WALL_SURFACE,
  type Surface,
} from '@/features/plans/domain/shell-look.utils';
import BoxInstances, { type BoxSpec } from './box-instances';
import { WALL_EDGE, shellBox } from '@/features/scene3d/domain/shell-geometry.utils';
import { surfaceMaterial } from '@/features/scene3d/domain/shell-materials.utils';
import { useIsoSink, useIsoZone } from '@/features/scene3d/application/iso-state.store';
import { useCutaway } from '@/features/scene3d/application/use-level';
import {
  CAP,
  CONCRETE,
  DADO,
  DADO_H,
  FLOOR_T,
  FLOOR_TINT,
  NONE,
  RAIL,
  SKIRT,
} from '@/features/scene3d/presentation/hallway-parts';
import { Feature, Lights } from '@/features/scene3d/presentation/hallway-fixtures';

function Shell({ h, cut }: { h: Hallway; cut: boolean }) {
  const plan = useStore((s) => s.plan);
  const H = cut ? WALL_CUT_H : WALL_H;
  const zf = h.face + h.depth;
  const zEnd = zf + HALL_WALL;
  const L = h.x1 - h.x0;
  const cx = (h.x0 + h.x1) / 2;
  const style = useMemo(() => {
    const w = plan.walls.find((x) => x.id === h.wallId);
    const f = w ? wallFaces(w)[h.facade] : { style: 'plaster' as const };
    const s = wallStyleOf(f.style);
    return { tint: faceTint(f), kind: WALLS[s].plain || s === 'glass' ? null : s };
  }, [plan.walls, h.wallId, h.facade]);
  const k = useKnobs();
  const surf = k.textures > 0 && style.kind ? WALL_SURFACE[style.kind] : undefined; // brick/plaster/... as real surfaces with metric uvs
  const look = h.look;
  const floorKind = look.floor;
  const floorTint = floorKind === 'terrazzo' ? FLOOR_TINT : '#ffffff';
  const floorSurf = k.textures > 0 ? FLOOR_SURFACE[floorKind] : undefined;
  const farTex = useMemo(
    () => (style.kind && !surf ? tiledTexture(style.kind, L + 2 * HALL_WALL, H) : null),
    [style.kind, surf, L, H],
  );
  const floorTex = useMemo(
    () => (floorSurf ? null : tiledTexture(floorKind, L + 2 * HALL_WALL, zEnd - h.face, h.x0, 0)),
    [floorSurf, floorKind, L, zEnd, h.face, h.x0],
  );
  useEffect(() => () => farTex?.dispose(), [farTex]);
  useEffect(() => () => floorTex?.dispose(), [floorTex]);

  const cd = zEnd - h.face;
  const cz = (h.face + zEnd) / 2;
  const tile = (s?: Surface) => () => ({ tile: s?.tile ?? 1, swap: s?.swap });
  const far = useMemo(
    () =>
      surf
        ? shellBox(
            L + 2 * HALL_WALL,
            H,
            HALL_WALL,
            k.bevelSegments,
            WALL_EDGE,
            [cx, H / 2, zf + HALL_WALL / 2],
            tile(surf),
          )
        : null,
    [surf, L, H, cx, zf, k.bevelSegments],
  );
  const pieces = useMemo(
    () => ([1, -1] as const).flatMap((s) => endWallPieces(h, s, H).map((p) => ({ s, ...p }))),
    [h, H],
  );
  const endX = (s: 1 | -1) => (s === 1 ? h.x1 + HALL_WALL / 2 : h.x0 - HALL_WALL / 2);
  const ends = useMemo(
    () =>
      surf
        ? pieces.map((p) =>
            shellBox(
              HALL_WALL,
              p.y1 - p.y0,
              p.z1 - p.z0,
              k.bevelSegments,
              WALL_EDGE,
              [
                p.s === 1 ? h.x1 + HALL_WALL / 2 : h.x0 - HALL_WALL / 2,
                (p.y0 + p.y1) / 2,
                (p.z0 + p.z1) / 2,
              ],
              tile(surf),
            ),
          )
        : [],
    [surf, pieces, h.x0, h.x1, k.bevelSegments],
  );
  const endTex = useMemo(
    () =>
      style.kind && !surf
        ? pieces.map((p) =>
            tiledTexture(style.kind!, p.z1 - p.z0, p.y1 - p.y0, p.z0 - h.face, p.y0),
          )
        : [],
    [style.kind, surf, pieces, h.face],
  );
  useEffect(() => () => endTex.forEach((t) => t.dispose()), [endTex]);
  const floor = useMemo(
    () =>
      floorSurf
        ? shellBox(
            L + 2 * HALL_WALL,
            FLOOR_T,
            cd,
            k.bevelSegments,
            0.008,
            [cx, FLOOR_T / 2, cz],
            tile(floorSurf),
          )
        : null,
    [floorSurf, L, cd, cx, cz, k.bevelSegments],
  );
  useEffect(
    () => () => {
      far?.dispose();
      ends.forEach((g) => g.dispose());
      floor?.dispose();
    },
    [far, ends, floor],
  );
  const facadeMat = useMemo(
    () => (surf ? surfaceMaterial(surf, style.tint, 0.9, k) : null),
    [surf, style.tint, k],
  );
  const floorMat = useMemo(
    () => (floorSurf ? surfaceMaterial(floorSurf, floorTint, 0.4, k) : null),
    [floorSurf, floorTint, k],
  );

  const facade = (i: number, map: typeof farTex) =>
    facadeMat ? (
      <primitive key={i} object={facadeMat} attach={`material-${i}`} />
    ) : (
      <meshStandardMaterial
        key={i}
        attach={`material-${i}`}
        map={map}
        color={style.tint}
        roughness={0.9}
      />
    );
  const paint = (i: number) => (
    <meshStandardMaterial
      key={i}
      attach={`material-${i}`}
      color={look.wallColor}
      roughness={0.92}
    />
  );
  const cap = <meshStandardMaterial attach="material-2" color={CAP} roughness={0.7} />;
  const deco = useMemo(() => {
    const t = 0.012;
    const skirt: BoxSpec[] = [];
    const dado: BoxSpec[] = [];
    const rail: BoxSpec[] = [];
    const upper: BoxSpec[] = [];
    const band = (b: BoxSpec, sx: number, sz: number) => {
      skirt.push({ ...b, y: 0.05, sy: 0.1, sx: sx + 0.01, sz: sz + 0.01 });
      dado.push({ ...b, y: (0.1 + DADO_H) / 2, sy: DADO_H - 0.1 });
      rail.push({ ...b, y: DADO_H + 0.015, sy: 0.03, sx: sx + 0.016, sz: sz + 0.016 });
    };
    const at = (x: number, z: number, sx: number, sz: number): BoxSpec => ({
      x,
      y: 0,
      z,
      sx,
      sy: 0,
      sz,
    });
    band(at(cx, zf - t / 2, L, t), L, t); // far wall
    for (const [x, s] of [
      [h.x1, -1],
      [h.x0, 1],
    ] as const)
      band(at(x + (s * t) / 2, h.face + h.depth / 2, t, h.depth), t, h.depth); // end walls
    for (const [a, b] of h.spans) {
      band(at((a + b) / 2, h.face + t / 2, b - a, t), b - a, t); // the flat's wall, between its openings
      upper.push({
        x: (a + b) / 2,
        y: DADO_H + 0.03 + (H - DADO_H - 0.03) / 2,
        z: h.face + t / 2,
        sx: b - a,
        sy: Math.max(0.001, H - DADO_H - 0.03),
        sz: t,
      });
    }
    return { skirt, dado, rail, upper };
  }, [h, cx, zf, L, H]);

  return (
    <>
      {/* floor, and the slab it rests on when the flat is raised */}
      <mesh position={[cx, FLOOR_T / 2, cz]} receiveShadow raycast={NONE}>
        {floor ? (
          <primitive object={floor} attach="geometry" />
        ) : (
          <boxGeometry args={[L + 2 * HALL_WALL, FLOOR_T, cd]} />
        )}
        {[0, 1, 3, 4, 5].map((i) => (
          <meshStandardMaterial key={i} attach={`material-${i}`} color={CONCRETE} roughness={0.9} />
        ))}
        {floorMat ? (
          <primitive object={floorMat} attach="material-2" />
        ) : (
          <meshStandardMaterial
            attach="material-2"
            map={floorTex}
            color={floorTint}
            roughness={0.4}
          />
        )}
      </mesh>
      {h.elevation > 0.01 && (
        <mesh
          position={[cx, -SLAB_T / 2, (h.face + zEnd) / 2]}
          castShadow
          receiveShadow
          raycast={NONE}
        >
          <boxGeometry args={[L + 2 * HALL_WALL, SLAB_T, cd]} />
          <meshStandardMaterial color={CONCRETE} roughness={0.9} />
        </mesh>
      )}
      {/* far wall: facade outside (+z), common-area paint inside */}
      <mesh position={[cx, H / 2, zf + HALL_WALL / 2]} castShadow receiveShadow raycast={NONE}>
        {far ? (
          <primitive object={far} attach="geometry" />
        ) : (
          <boxGeometry args={[L + 2 * HALL_WALL, H, HALL_WALL]} />
        )}
        {[0, 1, 3].map((i) => facade(i, farTex))}
        {facade(4, farTex)}
        {cap}
        {paint(5)}
      </mesh>
      {/* end walls: inside face looks into the corridor; the stairwell end has its doorway cut out */}
      {pieces.map((p, i) => (
        <mesh
          key={i}
          position={[endX(p.s), (p.y0 + p.y1) / 2, (p.z0 + p.z1) / 2]}
          castShadow
          receiveShadow
          raycast={NONE}
        >
          {ends[i] ? (
            <primitive object={ends[i]} attach="geometry" />
          ) : (
            <boxGeometry args={[HALL_WALL, p.y1 - p.y0, p.z1 - p.z0]} />
          )}
          {facade(p.s === 1 ? 0 : 1, endTex[i] ?? null)}
          {paint(p.s === 1 ? 1 : 0)}
          {cap}
          {[3, 4, 5].map((m) => facade(m, endTex[i] ?? null))}
        </mesh>
      ))}
      {look.flat.mat && (
        <mesh position={[0, FLOOR_T + 0.0075, h.face + 0.4]} receiveShadow raycast={NONE}>
          <boxGeometry args={[0.8, 0.015, 0.5]} />
          <meshStandardMaterial color="#3a3a3a" roughness={1} />
        </mesh>
      )}
      <BoxInstances boxes={deco.upper} color={look.wallColor} roughness={0.92} shadow={false} />
      <BoxInstances boxes={deco.dado} color={DADO} roughness={0.92} shadow={false} />
      <BoxInstances boxes={deco.rail} color={RAIL} shadow={false} />
      <BoxInstances boxes={deco.skirt} color={SKIRT} shadow={false} />
    </>
  );
}

/**
 * The shared building corridor outside a flat's front door (Building.entry "hallway"): part of the building shell, not an item, so it never takes
 * furniture, rooms or area. Mounted inside the lowest level so it lowers with the walls in cut-away.
 */

export default function BuildingHallway() {
  const plan = useStore((s) => s.plan);
  const cut = useCutaway();
  const ref = useRef<Group>(null);
  useIsoSink(ref, !!useIsoZone(), !cut); // Room mode: the corridor sinks away (its lamps, only there when the walls are up, stay in the graph)
  const h = hallwayOf(plan);
  if (!h) return null;
  return (
    <group ref={ref} position={[h.x, 0, h.y]} rotation={[0, Math.atan2(h.nx, h.ny), 0]}>
      <Shell h={h} cut={cut} />
      {!cut && (
        <>
          {h.features.map((f, i) => (
            <Feature key={i} f={f} h={h} />
          ))}
          <Lights h={h} />
        </>
      )}
    </group>
  );
}
