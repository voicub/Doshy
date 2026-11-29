import { afterEach, describe, expect, it } from 'vitest';
import { OrthographicCamera, Vector3 } from 'three';
import { wallCam } from '@/features/scene3d/domain/wall-camera.utils';
import { wallOrbitStep } from '@/features/scene3d/domain/wall-orbit.utils';

const rig = () => {
  const target = new Vector3(0, 0, 0);
  const cam = new OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  cam.position.set(0, 5, 10); // azimuth 0
  const azimuth = () => Math.atan2(cam.position.x - target.x, cam.position.z - target.z);
  return { target, cam, controls: { target, getAzimuthalAngle: azimuth } };
};

afterEach(() => {
  wallCam.rate = 0;
  wallCam.snap = null;
});

describe('wallOrbitStep', () => {
  it('does nothing and reports no motion while the wall display is not asking', () => {
    const { cam, controls } = rig();
    expect(wallOrbitStep(controls, cam, 0.016)).toBe(false);
    expect(cam.position.toArray()).toEqual([0, 5, 10]);
  });

  it('turns to a snapped corner once and clears the request', () => {
    const { cam, controls } = rig();
    wallCam.snap = 90;
    expect(wallOrbitStep(controls, cam, 0.016)).toBe(false); // a one-off: nothing keeps moving
    expect(controls.getAzimuthalAngle()).toBeCloseTo(Math.PI / 2, 9);
    expect(wallCam.snap).toBeNull();
    expect(cam.position.y).toBeCloseTo(5, 9);
  });

  it('turns steadily by rate times the frame time and reports the camera is moving', () => {
    const { cam, controls } = rig();
    wallCam.rate = 10; // degrees per second
    expect(wallOrbitStep(controls, cam, 0.1)).toBe(true);
    expect(controls.getAzimuthalAngle()).toBeCloseTo((1 * Math.PI) / 180, 9);
  });

  it('caps a late frame so the home never jumps', () => {
    const { cam, controls } = rig();
    wallCam.rate = 40;
    wallOrbitStep(controls, cam, 5); // a 5 s gap counts as 0.25 s
    expect(controls.getAzimuthalAngle()).toBeCloseTo((10 * Math.PI) / 180, 9);
  });

  it('keeps the distance to the target', () => {
    const { cam, controls, target } = rig();
    wallCam.rate = 30;
    wallOrbitStep(controls, cam, 0.2);
    expect(cam.position.distanceTo(target)).toBeCloseTo(new Vector3(0, 5, 10).length(), 9);
  });
});
