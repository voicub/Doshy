import { AdditiveBlending, Color, DoubleSide, ShaderMaterial } from 'three';

// The shader of a sun shaft: the four side faces of the light prism (src/features/daylight/domain/sun-shaft.utils.ts), additive, no depth write. No raymarching: how much air a
// view ray crosses in a convex prism is nearly the same for every ray, so each face is lit by how squarely it faces the eye (soft silhouette edges), fades along the beam (bright
// at the glass, gone at the floor), is thinned near the floor and near the eye (a walker passing through the beam never sees it pop), and is modulated by a two octave value
// noise: still, or drifting slowly when `uDrift` is 1, with dust motes in it when `uMotes` is above 0. The same source for every opening, so the renderer compiles it once.
const VERT = /* glsl */ `
attribute float aS;
varying float vS;
varying vec3 vLocal;
varying vec3 vView;
void main() {
  vS = aS;
  vLocal = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vView = mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;

const FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uMotes;
uniform float uTime;
uniform float uDrift;
varying float vS;
varying vec3 vLocal;
varying vec3 vView;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float vnoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z
  );
}

void main() {
  vec3 n = normalize(cross(dFdx(vView), dFdy(vView)));
  vec3 v = isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(-vView);
  float soft = pow(abs(dot(n, v)), 1.3);
  float along = pow(1.0 - vS, 1.0);
  float floorFade = smoothstep(0.0, 0.35, vLocal.y);
  float nearFade = isOrthographic ? 1.0 : smoothstep(0.3, 1.5, length(vView));
  vec3 p = vec3(vLocal.x * 1.7 + uTime * 0.02 * uDrift, vS * 3.0, vLocal.y * 1.3 + uTime * 0.035 * uDrift);
  float m = 0.62 + 0.52 * vnoise(p) + 0.24 * vnoise(p * 2.3 + 7.1);
  float base = soft * along * floorFade * nearFade;
  // dust motes caught in the light (Full, not reduced motion): small bright specks that drift with the air, on top of the beam (or alone where the real rays draw it)
  float speck = vnoise(vec3(vLocal.x * 14.0, vS * 22.0 + uTime * 0.12, vLocal.y * 14.0 - uTime * 0.07));
  float motes = uMotes * smoothstep(0.78, 0.92, speck) * 2.4;
  gl_FragColor = vec4(uColor, base * (uOpacity * m + motes));
  #include <colorspace_fragment>
}
`;

/** A sun shaft's material: set `uniforms.uOpacity`, `uColor` and (when drifting, with `uMotes`) `uTime` each frame. */
export function shaftMaterial(drift: boolean): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      uColor: { value: new Color() },
      uOpacity: { value: 0 },
      uMotes: { value: 0 },
      uTime: { value: 0 },
      uDrift: { value: drift ? 1 : 0 },
    },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    toneMapped: false,
  });
}
