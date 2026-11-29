import { describe, expect, it } from 'vitest';
import { OrthographicCamera, PerspectiveCamera } from 'three';
import { cameraAzimuth, isOrtho } from '@/features/scene3d/domain/camera.utils';

const lookingAtOriginFrom = (x: number, y: number, z: number) => {
  const cam = new OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  cam.position.set(x, y, z);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld();
  return cam;
};

describe('isOrtho', () => {
  it('narrows the orthographic scene camera and refuses a perspective one', () => {
    expect(isOrtho(new OrthographicCamera())).toBe(true);
    expect(isOrtho(new PerspectiveCamera())).toBe(false);
  });
});

describe('cameraAzimuth', () => {
  it('is 45 for the default isometric camera at +x +z', () => {
    expect(cameraAzimuth(lookingAtOriginFrom(10, 10, 10))).toBeCloseTo(45, 6);
  });

  it('is 0 for a camera on the +z side looking toward the plan up', () => {
    expect(cameraAzimuth(lookingAtOriginFrom(0, 8, 10))).toBeCloseTo(0, 6);
  });

  it('turns to 90 on the +x side and to -90 on the -x side', () => {
    expect(cameraAzimuth(lookingAtOriginFrom(10, 8, 0))).toBeCloseTo(90, 6);
    expect(cameraAzimuth(lookingAtOriginFrom(-10, 8, 0))).toBeCloseTo(-90, 6);
  });

  it('ignores how high the camera sits', () => {
    expect(cameraAzimuth(lookingAtOriginFrom(10, 1, 10))).toBeCloseTo(
      cameraAzimuth(lookingAtOriginFrom(10, 40, 10)),
      6,
    );
  });
});
