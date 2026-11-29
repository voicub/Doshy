import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_CAMERA_YAW,
  getCameraYaw,
  planDirOf,
  screenAngleOf,
  setCameraYaw,
  subscribeCameraYaw,
} from '@/features/scene3d/domain/camera-yaw.utils';

afterEach(() => setCameraYaw(DEFAULT_CAMERA_YAW));

describe('the camera yaw', () => {
  it('starts at the isometric default', () => {
    expect(getCameraYaw()).toBe(45);
  });

  it('tells subscribers when it changes and not for a change under a tenth of a degree', () => {
    const seen = vi.fn();
    const off = subscribeCameraYaw(seen);
    setCameraYaw(45.05);
    expect(seen).not.toHaveBeenCalled();
    expect(getCameraYaw()).toBe(45);
    setCameraYaw(90);
    expect(seen).toHaveBeenCalledTimes(1);
    expect(getCameraYaw()).toBe(90);
    off();
    setCameraYaw(10);
    expect(seen).toHaveBeenCalledTimes(1);
  });
});

describe('planDirOf', () => {
  it('points up the plan (-z) for north on a plan whose up is north', () => {
    const [dx, dz] = planDirOf(0);
    expect(dx).toBeCloseTo(0, 9);
    expect(dz).toBeCloseTo(-1, 9);
  });

  it('points east (+x) for a compass bearing of 90', () => {
    const [dx, dz] = planDirOf(90);
    expect(dx).toBeCloseTo(1, 9);
    expect(dz).toBeCloseTo(0, 9);
  });

  it('takes the plan bearing off the compass bearing', () => {
    const [dx, dz] = planDirOf(90, 90);
    expect(dx).toBeCloseTo(0, 9);
    expect(dz).toBeCloseTo(-1, 9);
  });
});

describe('screenAngleOf', () => {
  it('is 0 (up the screen) for plan up seen from the +z side', () => {
    expect(screenAngleOf([0, -1], 0)).toBeCloseTo(0, 9);
  });

  it('turns the arrow with the camera', () => {
    expect(screenAngleOf([0, -1], 90)).toBeCloseTo(90, 9);
    expect(screenAngleOf([0, -1], 180)).toBeCloseTo(180, 9);
  });

  it('keeps the angle between two directions whatever the yaw', () => {
    const a = screenAngleOf([1, 0], 30);
    const b = screenAngleOf([0, -1], 30);
    expect(a - b).toBeCloseTo(90, 9);
  });
});
