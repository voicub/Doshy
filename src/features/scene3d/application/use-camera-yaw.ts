import { useSyncExternalStore } from 'react';
import {
  DEFAULT_CAMERA_YAW,
  getCameraYaw,
  subscribeCameraYaw,
} from '@/features/scene3d/domain/camera-yaw.utils';

/** The camera's azimuth in degrees, live (HUD compasses). */
export const useCameraYaw = () =>
  useSyncExternalStore(subscribeCameraYaw, getCameraYaw, () => DEFAULT_CAMERA_YAW);
