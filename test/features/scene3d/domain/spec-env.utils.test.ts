import { describe, expect, it } from 'vitest';
import { MeshPhysicalMaterial, MeshStandardMaterial, ShaderChunk } from 'three';
import { SPEC_GAIN, specGainOf, withSpecGain } from '@/features/scene3d/domain/spec-env.utils';
import { installSpecEnvGain } from '@/features/scene3d/domain/spec-env-install.utils';

describe('installSpecEnvGain', () => {
  it('multiplies only the radiance (specular) lookup, once, with a default of 1', () => {
    expect(installSpecEnvGain()).toBe(true);
    const chunk = ShaderChunk.envmap_physical_pars_fragment;
    expect(chunk.match(/SPEC_ENV_GAIN/g)?.length).toBe(3); // the guard, the default, the use
    expect(chunk).toContain('#define SPEC_ENV_GAIN 1.0');
    expect(chunk).toContain('return envMapColor.rgb * envMapIntensity * SPEC_ENV_GAIN;');
    expect(chunk).toContain('return PI * envMapColor.rgb * envMapIntensity;'); // the diffuse half is untouched
    const before = ShaderChunk.envmap_physical_pars_fragment;
    installSpecEnvGain();
    expect(ShaderChunk.envmap_physical_pars_fragment).toBe(before);
  });
});

describe('specGainOf', () => {
  it('gives metal and glass the full gain, a coat less, and the rest nothing', () => {
    expect(specGainOf({ metal: 1, clearcoat: 0 })).toBe(SPEC_GAIN.metal);
    expect(specGainOf({ metal: 0, clearcoat: 0 }, true)).toBe(SPEC_GAIN.glass);
    expect(specGainOf({ metal: 0, clearcoat: 0.6 })).toBe(SPEC_GAIN.coat);
    expect(specGainOf({ metal: 0.2, clearcoat: 0.1 })).toBe(1);
  });
});

describe('withSpecGain', () => {
  it('sets the define on a material and leaves a gain of 1 alone', () => {
    const m = withSpecGain(new MeshStandardMaterial(), 2.2);
    expect(m.defines?.SPEC_ENV_GAIN).toBe('2.20');
    expect(withSpecGain(new MeshPhysicalMaterial(), 1).defines?.SPEC_ENV_GAIN).toBeUndefined();
  });
});
