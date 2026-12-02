'use client';
import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo } from 'react';
import { BufferAttribute, BufferGeometry, DoubleSide, MeshBasicMaterial } from 'three';
import { washGeometry, type WashRoom } from '@/features/thermal/domain/wash-geometry.utils';

/**
 * The coloured rooms of one level as ONE mesh (one draw call): flat quads on the floor, or soft boxes with a floor-to-ceiling gradient. Built when the rooms change and
 * drawn like any static mesh: no frame callback, nothing keeps the render loop awake. The pointer passes straight through it.
 */
export default function WashMesh({
  rooms,
  volume,
  opacity,
  order = 2,
}: {
  rooms: readonly WashRoom[];
  volume: boolean;
  opacity: number;
  order?: number;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const geometry = useMemo(() => {
    const b = washGeometry(rooms, volume);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(b.positions, 3));
    g.setAttribute('color', new BufferAttribute(b.colors, 4));
    g.setIndex(new BufferAttribute(b.index, 1));
    return g;
  }, [rooms, volume]);
  const material = useMemo(
    () =>
      new MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        toneMapped: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    [],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);
  // layout effect: the opacity must be right before the first frame that draws this mesh
  useLayoutEffect(() => {
    material.opacity = opacity;
    invalidate(); // the scene may be idling between frames
  }, [material, opacity, geometry, invalidate]);
  if (!rooms.length) return null;
  return <mesh geometry={geometry} material={material} renderOrder={order} raycast={() => null} />;
}
