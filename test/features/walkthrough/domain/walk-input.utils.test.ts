import { beforeEach, describe, expect, it } from 'vitest';
import { addLook, resetWalkInput, walkInput } from '@/features/walkthrough/domain/walk-input.utils';

describe('the walker input', () => {
  beforeEach(() => resetWalkInput());

  it('turns the head by pixels at a rate per pixel, adding up until the frame takes it', () => {
    addLook(10, -4, 0.002);
    addLook(5, 4, 0.002);

    expect(walkInput.yaw).toBeCloseTo(0.03);
    expect(walkInput.pitch).toBeCloseTo(0);
  });

  it('reset clears the keys, the stick, the turning, the asked floor, a waiting jump, a toggled crouch, a teleport, the lock and the held name', () => {
    walkInput.keys.add('KeyW');
    walkInput.stick = { forward: 1, strafe: -1, sprint: true };
    walkInput.level = 'L1';
    walkInput.jump = true;
    walkInput.crouch = true;
    walkInput.teleport = { x: 1, y: 2, level: 'L0', h: 0, yaw: 0 };
    walkInput.locked = true;
    walkInput.aimHold = 99;
    addLook(100, 100, 0.01);

    resetWalkInput();

    expect(walkInput.keys.size).toBe(0);
    expect(walkInput.stick).toEqual({ forward: 0, strafe: 0, sprint: false });
    expect(walkInput).toMatchObject({
      yaw: 0,
      pitch: 0,
      level: null,
      jump: false,
      crouch: false,
      teleport: null,
      locked: false,
      aimHold: 0,
    });
  });
});
