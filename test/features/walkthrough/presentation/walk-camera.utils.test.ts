import { describe, expect, it } from 'vitest';
import { OrthographicCamera, PerspectiveCamera, Vector3 } from 'three';
import {
  NEAR,
  WALK_FOV,
  blendCamera,
  eyePose,
  isoPose,
  newPose,
  walkLens,
  type Pose,
} from '@/features/walkthrough/presentation/walk-camera.utils';

const forward = (quat: Pose['quat']) => new Vector3(0, 0, -1).applyQuaternion(quat);

describe('the walk camera poses', () => {
  describe('eyePose', () => {
    it('looks up the plan with no turn (plan up is -z in the scene)', () => {
      const pose = eyePose(2, 1.6, 3, 0, 0, newPose());

      expect(pose.pos.toArray()).toEqual([2, 1.6, 3]);
      expect(pose.fov).toBe(WALK_FOV);
      const f = forward(pose.quat);
      expect([f.x, f.y, f.z].map((v) => Math.round(v * 1000) / 1000)).toEqual([0, 0, -1]);
    });

    it('turns clockwise: a quarter turn faces east', () => {
      const f = forward(eyePose(0, 1.6, 0, Math.PI / 2, 0, newPose()).quat);

      expect(f.x).toBeCloseTo(1);
      expect(f.z).toBeCloseTo(0);
    });

    it('tips up for a positive pitch', () => {
      const f = forward(eyePose(0, 1.6, 0, 0, 0.5, newPose()).quat);

      expect(f.y).toBeCloseTo(Math.sin(0.5));
    });
  });

  describe('isoPose', () => {
    const ortho = () => {
      const cam = new OrthographicCamera(-8, 8, 5, -5, 0.1, 500);
      cam.position.set(20, 20, 20);
      cam.zoom = 2;
      return cam;
    };

    it('sits on the same side of the target, far enough back to span the same height with a narrow lens', () => {
      const pose = isoPose(ortho(), new Vector3(0, 0, 0), newPose());

      const direction = pose.pos.clone().normalize();
      expect(direction.x).toBeCloseTo(1 / Math.sqrt(3));
      expect(direction.y).toBeCloseTo(1 / Math.sqrt(3));
      const spanned = 2 * pose.pos.length() * Math.tan((pose.fov * Math.PI) / 360);
      expect(spanned).toBeCloseTo(10 / 2); // top to bottom (10 m) at zoom 2
    });

    it('looks at the target', () => {
      const target = new Vector3(1, 0, -2);

      const pose = isoPose(ortho(), target, newPose());

      const toTarget = target.clone().sub(pose.pos).normalize();
      expect(forward(pose.quat).dot(toTarget)).toBeCloseTo(1);
    });

    it('survives a camera sitting on its target', () => {
      const cam = ortho();
      cam.position.set(0, 0, 0);

      const pose = isoPose(cam, new Vector3(0, 0, 0), newPose());

      expect(Number.isFinite(pose.pos.length())).toBe(true);
      expect(pose.pos.length()).toBeGreaterThan(0);
    });
  });

  describe('blendCamera', () => {
    const from = () => eyePose(0, 1.6, 0, 0, 0, newPose());
    const to = () => eyePose(10, 5, 0, 0, 0, newPose());

    it('is the first pose at 0 and the second at 1', () => {
      const cam = new PerspectiveCamera();

      blendCamera(cam, from(), to(), 0, 0, 60);
      expect(cam.position.toArray()).toEqual([0, 1.6, 0]);
      blendCamera(cam, from(), to(), 1, 0, 60);

      expect(cam.position.toArray()).toEqual([10, 5, 0]);
    });

    it('is half way in the middle', () => {
      const cam = new PerspectiveCamera();

      blendCamera(cam, from(), to(), 0.5, 0, 60);

      expect(cam.position.x).toBeCloseTo(5);
      expect(cam.position.y).toBeCloseTo(3.3);
    });

    it('slides the clip planes with how isometric the lens still is', () => {
      const cam = new PerspectiveCamera();

      blendCamera(cam, from(), to(), 0, 0, 60);
      expect([cam.near, cam.far]).toEqual([NEAR, 60]);
      blendCamera(cam, from(), to(), 0, 1, 60);

      expect(cam.near).toBeCloseTo(12);
      expect(cam.far).toBeCloseTo(340);
    });
  });

  it('the walking lens is the walking field of view with a near plane of centimetres', () => {
    const cam = new PerspectiveCamera(10, 1, 12, 340);

    walkLens(cam, 32);

    expect([cam.fov, cam.near, cam.far]).toEqual([WALK_FOV, NEAR, 32]);
  });
});
