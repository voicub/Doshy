'use client';
import { useEffect, useMemo } from 'react';
import { BoxGeometry, EdgesGeometry } from 'three';
import type { Box } from '@/features/plan-editor/domain/selection-box.utils';

const DEG = Math.PI / 180;
export const CYAN = '#5ad7ff';
export const WARN = '#ff7a45';

/** Hairline edges of an oriented box, drawn over everything (depth test off) so a piece stays outlined behind walls and other furniture. A tilted piece is outlined tilted, like the piece. */
export function BoxEdges({
  box,
  color,
  opacity = 1,
}: {
  box: Box;
  color: string;
  opacity?: number;
}) {
  const t = box.tilted;
  const height = t ? t.h : box.y1 - box.y0;
  const geo = useMemo(() => {
    const b = new BoxGeometry(box.w, height, box.d);
    const e = new EdgesGeometry(b);
    b.dispose();
    return e;
  }, [box.w, height, box.d]);
  useEffect(() => () => geo.dispose(), [geo]);
  const lines = (
    <lineSegments
      geometry={geo}
      position={t ? [0, t.elev + t.h / 2, 0] : [box.x, (box.y0 + box.y1) / 2, box.z]}
      rotation={t ? undefined : [0, -box.rot * DEG, 0]}
      renderOrder={30}
    >
      <lineBasicMaterial
        color={color}
        transparent
        opacity={opacity}
        depthTest={false}
        toneMapped={false}
      />
    </lineSegments>
  );
  return t ? (
    <group
      position={[box.x + t.pose.offset[0], box.lv + t.pose.offset[1], box.z + t.pose.offset[2]]}
      rotation={t.pose.rotation}
    >
      {lines}
    </group>
  ) : (
    lines
  );
}

/** Translucent plate on the floor under a box: the footprint a selected piece occupies. */
export function Plate({ box, color }: { box: Box; color: string }) {
  return (
    <mesh
      position={[box.x, box.lv + 0.075, box.z]}
      rotation={[-Math.PI / 2, 0, -box.rot * DEG]}
      renderOrder={5}
    >
      <planeGeometry args={[box.w, box.d]} />
      <meshBasicMaterial
        color={color}
        transparent
        opacity={0.16}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}
