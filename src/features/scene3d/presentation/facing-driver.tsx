'use client';
import { useFrame } from '@react-three/fiber';
import { publishFacing } from '@/features/scene3d/application/facing-state.store';
import { cameraAzimuth } from '@/features/scene3d/domain/camera.utils';

/**
 * Mounted once inside the Canvas: follows the camera's horizontal direction whoever moves it (mouse, touch, keys, presets, the Rig's animated goals) and publishes it.
 * No early return while Cut-away is on: one trig call per frame, and the hooks of facing-state.store.ts hand back undefined then, so nothing re-renders.
 */
export function FacingDriver() {
  useFrame(({ camera }) => publishFacing(cameraAzimuth(camera)));
  return null;
}
