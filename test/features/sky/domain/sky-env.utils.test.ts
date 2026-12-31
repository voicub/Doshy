import { describe, expect, it } from 'vitest';
import { Euler, Vector3 } from 'three';
import { SUN_BOX, envTurnFor } from '@/features/sky/domain/sky-env.utils';

const horizontalAngle = (v: Vector3) => Math.atan2(v.x, v.z);

describe('envTurnFor', () => {
  it('puts the sun box of the painted sky under the sun, whichever way the sun is', () => {
    for (const az of [0, 0.7, 1.9, -2.4, 3.1]) {
      const sun = { x: Math.sin(az) * 0.8, z: Math.cos(az) * 0.8 };
      const turned = new Vector3(...SUN_BOX).applyEuler(
        new Euler(0, envTurnFor(sun.x, sun.z, 0), 0),
      );
      const d = Math.atan2(
        Math.sin(horizontalAngle(turned) - az),
        Math.cos(horizontalAngle(turned) - az),
      );
      expect(Math.abs(d)).toBeLessThan(1e-9);
    }
  });
  it('keeps the previous turn while the sun is overhead', () => {
    expect(envTurnFor(0.001, -0.002, 1.25)).toBe(1.25);
  });
});
