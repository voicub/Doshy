import { AdditiveBlending, ConeGeometry, DoubleSide, MeshBasicMaterial } from 'three';

// The cone of light under a ceiling fixture: a unit cone (apex up, base down) scaled per lamp, drawn by an ordinary additive basic material so its colour, opacity and
// visibility are the standard fields the lamp's frame already writes. Only its alpha is changed (one chunk): how squarely the surface faces the eye (a soft silhouette), a
// fade from the bulb to the floor, a fade near the eye for a walker and, at Full, a value noise that drifts slowly. The source is the same for every lamp, so the
// renderer compiles it once per variant.

/** The unit cone, shared: apex at y = +0.5, base at y = -0.5, radius 1, open at the base. */
export const CONE_GEOMETRY = new ConeGeometry(1, 1, 20, 1, true);

/** Seconds, written once a frame by the lamps (every cone shares this one uniform). */
export const CONE_TIME = { value: 0 };

const VERT_DECL =
  'varying vec3 vConeN;\nvarying vec3 vConeV;\nvarying vec3 vConeP;\nvarying float vConeS;\n';
const VERT_BODY =
  'vConeS = 0.5 - position.y;\nvConeP = position;\nvConeN = normalMatrix * normal;\nvConeV = (modelViewMatrix * vec4(position, 1.0)).xyz;\n';

const FRAG_DECL = /* glsl */ `
varying vec3 vConeN;
varying vec3 vConeV;
varying vec3 vConeP;
varying float vConeS;
uniform float uConeTime;
float coneHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float coneNoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(coneHash(i), coneHash(i + vec3(1, 0, 0)), f.x), mix(coneHash(i + vec3(0, 1, 0)), coneHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(coneHash(i + vec3(0, 0, 1)), coneHash(i + vec3(1, 0, 1)), f.x), mix(coneHash(i + vec3(0, 1, 1)), coneHash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z
  );
}
`;

const FRAG_BODY = /* glsl */ `
{
  vec3 cn = normalize(vConeN);
  vec3 cv = isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(-vConeV);
  float facing = pow(abs(dot(cn, cv)), 1.4);
  float along = pow(1.0 - vConeS, 1.5);
  float nearFade = isOrthographic ? 1.0 : smoothstep(0.3, 1.4, length(vConeV));
  float grain = 1.0;
  #ifdef CONE_NOISE
  grain = 0.7 + 0.6 * coneNoise(vec3(vConeP.x * 3.0, vConeS * 4.0 + uConeTime * 0.04, vConeP.z * 3.0));
  #endif
  diffuseColor.a *= facing * along * nearFade * grain;
}
`;

/** A lamp cone's material. `noise`: the Full tier's drifting grain. Set `color` and `opacity` as for any basic material; `visible = false` skips the draw. */
export function coneMaterial(noise: boolean): MeshBasicMaterial {
  const m = new MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    toneMapped: false,
  });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uConeTime = CONE_TIME;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_DECL}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_BODY}`);
    shader.fragmentShader = `${noise ? '#define CONE_NOISE\n' : ''}${shader.fragmentShader}`
      .replace('#include <common>', `#include <common>\n${FRAG_DECL}`)
      .replace('#include <opaque_fragment>', `${FRAG_BODY}\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => (noise ? 'lamp-cone-noise' : 'lamp-cone');
  return m;
}
