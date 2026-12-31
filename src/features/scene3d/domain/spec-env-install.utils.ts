import { ShaderChunk } from 'three';

// Teaches three's shader chunk the specular gain of `spec-env.utils.ts` (see there for what it is and why).

const NEEDLE = 'return envMapColor.rgb * envMapIntensity;'; // the first one is getIBLRadiance; the irradiance has a `PI *` in front

let installed = false;
/** Teaches three's shader chunk the gain (once). A three whose chunk reads differently is left alone: no gain, no harm. */
export function installSpecEnvGain(): boolean {
  if (installed) return true;
  const src = ShaderChunk.envmap_physical_pars_fragment;
  if (!src.includes(NEEDLE)) return false;
  ShaderChunk.envmap_physical_pars_fragment =
    '#ifndef SPEC_ENV_GAIN\n#define SPEC_ENV_GAIN 1.0\n#endif\n' +
    src.replace(NEEDLE, 'return envMapColor.rgb * envMapIntensity * SPEC_ENV_GAIN;');
  installed = true;
  return true;
}
