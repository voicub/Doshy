'use client';
import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Frustum, Matrix4, Vector3 } from 'three';
import { useQuality } from '@/core/lib/quality.store';
import { useDrawnModels } from '@/features/models/application/model-drawn.store';
import { isOrtho } from '@/features/scene3d/domain/camera.utils';
import {
  lodReport,
  lodVersion,
  updateLod,
  type LodView,
} from '@/features/scene3d/domain/model-lod.runtime';
import { TIER_LOD } from '@/features/scene3d/domain/screen-lod.utils';

/** Frames between two decisions of a still scene (a piece moved by hand changes size without the camera moving). */
const REFRESH_FRAMES = 20;

/**
 * Decides the level of detail of every placed imported model from its size on the screen (src/features/scene3d/domain/screen-lod.utils.ts): the camera moved, a copy
 * came or went, or every `REFRESH_FRAMES` frames. A change asks for a frame and publishes what the copies draw to the budget meter's store. Renders nothing.
 */
export default function ModelLodDriver() {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const tier = useQuality((s) => s.tier);
  const publish = useDrawnModels((s) => s.set);
  const work = useMemo(
    () => ({
      frustum: new Frustum(),
      m: new Matrix4(),
      eye: new Vector3(),
      sig: new Float64Array(8),
    }),
    [],
  );
  const last = useRef({ version: -1, frame: 0, tier });
  useFrame(() => {
    const { frustum, m, eye, sig } = work;
    camera.updateMatrixWorld();
    const p = camera.position;
    const q = camera.quaternion;
    const zoom = isOrtho(camera) ? camera.zoom : 0;
    const same =
      p.x === sig[0] &&
      p.y === sig[1] &&
      p.z === sig[2] &&
      zoom === sig[3] &&
      q.x === sig[4] &&
      q.y === sig[5] &&
      q.z === sig[6] &&
      q.w === sig[7];
    const v = lodVersion();
    const l = last.current;
    l.frame++;
    if (same && v === l.version && l.tier === tier && l.frame % REFRESH_FRAMES) return;
    sig.set([p.x, p.y, p.z, zoom, q.x, q.y, q.z, q.w]);
    l.version = v;
    l.tier = tier;
    frustum.setFromProjectionMatrix(
      m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    eye.copy(p);
    const view: LodView = {
      camera: isOrtho(camera)
        ? { ortho: true, zoom: camera.zoom }
        : {
            ortho: false,
            fovDeg: 'fov' in camera ? Number(camera.fov) : 50,
            viewportH: size.height,
          },
      eye,
      frustum,
    };
    if (updateLod(view, TIER_LOD[tier]) || l.frame === 1) {
      invalidate();
      publish(lodReport());
    }
  });
  return null;
}
