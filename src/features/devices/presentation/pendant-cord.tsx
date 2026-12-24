'use client';
import { CylinderGeometry, MeshStandardMaterial } from 'three';
import { CEILING_Y } from '@/features/catalog/domain/light-model-role.utils';

const MIN_CORD = 0.03; // a light that sits against its ceiling needs no cord
const CORD_GEO = new CylinderGeometry(0.006, 0.006, 1, 6); // one unit tall, stretched per pendant: nothing is built per copy
const CORD_MAT = new MeshStandardMaterial({ color: '#1b1d21', roughness: 0.7 });

/**
 * The cord of a model pendant: a thin black line from the top of the model up to the ceiling (the 2.6 m the catalog pendants hang from), so a model that hangs
 * lower than the ceiling still looks hung. One mesh, shared geometry and material, no shadow.
 */
export default function PendantCord({ top }: { top: number }) {
  const len = CEILING_Y - top;
  if (len < MIN_CORD) return null;
  return (
    <mesh
      geometry={CORD_GEO}
      material={CORD_MAT}
      position={[0, top + len / 2, 0]}
      scale={[1, len, 1]}
      raycast={() => null}
    />
  );
}
