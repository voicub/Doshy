'use client';
import { useEffect, useMemo } from 'react';
import { AdditiveBlending, BoxGeometry, EdgesGeometry } from 'three';
import { useThemeColors } from '@/core/hooks/use-theme-colors';
import { gearDefOf, type LocalPose } from '@/features/racks/domain/rack-geometry.utils';
import type { RigGear } from '@/features/racks/domain/rack-rig-gear.utils';

/** The outline stands this far (m) off every side of the piece, so it never z-fights the faceplate. */
const MARGIN = 0.004;
const noRaycast = () => null;

/**
 * The glow around the selected piece (the one Locate flashes is selected too): its edges as lines and a faint additive shell, in the theme's accent. Mounted only while a
 * piece is selected; no per-frame work. The lines are not tone mapped, so with bloom they glow.
 */
export default function RackSelectOutline({ gear, pose }: { gear: RigGear; pose: LocalPose }) {
  const accent = useThemeColors().accent;
  const def = gearDefOf(gear.kind);
  const box = useMemo(() => {
    if (!def) return null;
    const shell = new BoxGeometry(def.w + 2 * MARGIN, def.h + 2 * MARGIN, def.d + 2 * MARGIN);
    return { shell, edges: new EdgesGeometry(shell) };
  }, [def]);
  useEffect(
    () => () => {
      box?.shell.dispose();
      box?.edges.dispose();
    },
    [box],
  );
  if (!def || !box) return null;
  return (
    <group position={[pose.x, pose.y + def.h / 2, pose.z]}>
      <lineSegments geometry={box.edges} raycast={noRaycast}>
        <lineBasicMaterial color={accent} toneMapped={false} depthTest={false} transparent />
      </lineSegments>
      <mesh geometry={box.shell} raycast={noRaycast}>
        <meshBasicMaterial
          color={accent}
          transparent
          opacity={0.1}
          depthWrite={false}
          blending={AdditiveBlending}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}
