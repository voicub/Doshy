'use client';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type { Mesh } from 'three';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  RedFormat,
  RepeatWrapping,
  RingGeometry,
  ShaderMaterial,
  SRGBColorSpace,
  UnsignedByteType,
  Vector2,
  Vector3,
  Vector4,
  type Camera,
  type IUniform,
  type WebGLRenderer,
} from 'three';
import { usePreviewSky } from '@/features/daylight/application/daylight-preview.store';
import { useNightSky } from '@/features/sky/application/use-night-sky';
import { useKnobs } from '@/core/lib/quality.store';
import {
  inverseAces,
  makeSkyLook,
  skyLook,
  type Rgb,
} from '@/features/sky/domain/sky-gradient.utils';
import { cloudNoiseTexels } from '@/features/sky/domain/sky-noise.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { useThemeColors } from '@/core/hooks/use-theme-colors';
import { useSky } from '@/features/sky/application/use-sky';
import { keepAlive } from '@/core/lib/frame-pacer.utils';
import { isOrtho } from '@/features/scene3d/domain/camera.utils';
import { useReducedMotion } from '@/core/hooks/use-reduced-motion';
import { followCamera, ISO_FOV } from './night-sky';
import { makeSkyUniforms, type SkyUniforms } from './night-sky-shader.utils';
import { live } from '@/features/sky/domain/sky-live.runtime';

const { damp } = MathUtils;
const RAD = Math.PI / 180;
const FOLLOW_RATE = 2.2; // the sun's glide after a preset switch: the same rate as the lighting (SkyDriver DAY_RATE)
const STAR_CELLS = 52; // star grid: cells per radian, about 1.1 degrees: ~400 stars over the sky at one in 67 cells
const NOISE_SIZE = 128;
const DRIFT_SPEED = 0.002; // noise tiles per second at no wind
const VEIL_INNER = 0.6; // the lawn starts to melt into the haze this share of the way out, and has all but vanished at the edge
const VEIL_OUTER = 1.45; // ... and the haze goes on past the square lawn's corners
const MAX_PITCH = 1.2;
const ISO_STRETCH = 2.2; // the isometric sky's height gradient is spread this much wider than the real one (see the shader)

/** A full-screen triangle at the far plane: the sky is a view-direction shader, so it needs no texture the size of the screen and no regeneration when the sun moves. */
const VERT = /* glsl */ `
uniform mat3 uView;
uniform mat4 uProj;
varying vec3 vRay;
void main() {
  gl_Position = vec4(position.xy, 1.0, 1.0);
  // the pixel's ray in camera space, turned back into the scene (uView is scene -> camera, so a row vector times it is the inverse)
  vRay = vec3(position.x / uProj[0][0], position.y / uProj[1][1], -1.0) * uView;
}`;

const FRAG = /* glsl */ `
#include <common>
#include <dithering_pars_fragment>
uniform vec3 uZenith;
uniform vec3 uMid;
uniform vec3 uHorizon;
uniform float uFlash;
uniform float uStretch;
varying vec3 vRay;
#ifdef SKY_GLOW
uniform vec4 uGlow;
uniform vec3 uSunDir;
uniform vec4 uSun;
uniform float uSunDisc;
uniform vec3 uMoonDir;
uniform vec4 uMoon;
#endif
#ifdef SKY_STARS
uniform float uStars;
uniform float uStarPx;
float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
#endif
#ifdef SKY_CLOUDS
uniform sampler2D uNoise;
uniform vec2 uDrift;
uniform float uCloud;
uniform vec3 uCloudLit;
uniform vec3 uCloudShade;
#endif
void main() {
  vec3 d = normalize(vRay);
  // the isometric view shows only a strip of sky above the ground's far edge: its height is stretched so the gradient and the clouds read across that strip (the walker's sky is not)
  vec3 dc = normalize(vec3(d.x, max(d.y, 0.0) * uStretch, d.z));
  float up = dc.y;
  vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.32, up));
  col = mix(col, uZenith, smoothstep(0.18, 0.95, up));
#ifdef SKY_GLOW
  // the horizon band: strongest on the sun's side, and clear of the horizon line itself so the ground's haze (one colour) meets the sky without a seam
  vec2 hd = normalize(d.xz + vec2(1e-4));
  vec2 sd = normalize(uSunDir.xz + vec2(1e-4));
  float side = 0.5 + 0.5 * dot(hd, sd);
  col = mix(col, uGlow.rgb, clamp(uGlow.a * smoothstep(0.0, 0.05, up) * exp(-up * 6.0) * (0.25 + 0.75 * side * side), 0.0, 1.0));
#endif
#ifdef SKY_CLOUDS
  if (uCloud > 0.02 && d.y > 0.0) {
    vec2 p = dc.xz / (dc.y + 0.2) * 0.45 + uDrift;
    float n = texture2D(uNoise, p).r * 0.65 + texture2D(uNoise, p * 2.7 + 0.31).r * 0.35;
    float thr = mix(0.78, 0.18, uCloud);
    float a = smoothstep(thr, thr + 0.28, n) * smoothstep(0.0, 0.1, dc.y) * (0.55 + 0.45 * uCloud);
    vec3 cc = mix(uCloudLit, uCloudShade, smoothstep(thr + 0.1, thr + 0.6, n) * (0.4 + 0.6 * uCloud));
    col = mix(col, cc, a);
  }
#endif
#ifdef SKY_STARS
  if (uStars > 0.01 && d.y > 0.0) {
    vec2 g = vec2(atan(d.x, -d.z), asin(clamp(d.y, -1.0, 1.0))) * ${STAR_CELLS.toFixed(1)};
    vec2 id = floor(g);
    if (hash21(id) > 0.985) {
      vec2 o = vec2(hash21(id + 7.7), hash21(id + 13.1));
      vec2 f = fract(g) - 0.5 - (o - 0.5) * 0.7;
      float r = (1.0 + 1.6 * o.x) / uStarPx;
      col += mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.92, 0.8), o.y) * exp(-dot(f, f) / (r * r) * 1.6) * uStars * (0.35 + 0.65 * o.x) * smoothstep(0.0, 0.12, d.y);
    }
  }
#endif
#ifdef SKY_GLOW
  // the broad glows rise from nothing at the horizon line (the haze below it, one flat colour, has none), so the horizon never shows as a step; the discs are their own
  float ground = smoothstep(0.0, 0.12, d.y);
  float cs = max(dot(d, uSunDir), 0.0);
  col += uSun.rgb * (uSun.a * (0.3 * pow(cs, 6.0) + 0.55 * pow(cs, 48.0)) * ground + uSunDisc * 1.6 * smoothstep(0.99955, 0.99982, cs) * step(0.0, d.y));
  float cm = max(dot(d, uMoonDir), 0.0);
  col += uMoon.rgb * uMoon.a * ((0.35 * pow(cm, 30.0) + 0.5 * pow(cm, 200.0)) * ground + 1.1 * smoothstep(0.9996, 0.99985, cm) * step(0.0, d.y));
#endif
  col += uFlash * vec3(0.55, 0.65, 1.0);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <dithering_fragment>
}`;

type Uniforms = Record<string, IUniform>;

const TMP_COLOR = new Color();
const PRE: Rgb = [0, 0, 0];
const TMP = { forward: new Vector3(), edge: new Vector3(), size: new Vector2() };

/** sRGB triple -> the material's linear colour, as it should appear on screen. */
const setRgb = (c: Color, rgb: Rgb): void => void c.setRGB(rgb[0], rgb[1], rgb[2], SRGBColorSpace);
/** The colour the shader has to draw for `rgb` to appear on screen after tone mapping (see inverseAces). */
function setPre(c: Color, rgb: Rgb): void {
  setRgb(c, rgb);
  PRE[0] = c.r;
  PRE[1] = c.g;
  PRE[2] = c.b;
  inverseAces(PRE, PRE);
  c.setRGB(PRE[0], PRE[1], PRE[2]);
}
/** sRGB triple + strength -> a vec4 uniform (colour linear, strength in w); `pre`: a colour that is mixed in (so tone-mapped), not added. */
function setRgba(v: Vector4, rgb: Rgb, a: number, pre: boolean): void {
  (pre ? setPre : setRgb)(TMP_COLOR, rgb);
  v.set(TMP_COLOR.r, TMP_COLOR.g, TMP_COLOR.b, a);
}

const triangle = (): BufferGeometry => {
  const g = new BufferGeometry();
  g.setAttribute(
    'position',
    new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
  );
  return g;
};

/** The haze the lawn melts into: a flat ring on the ground, clear at the inner edge, the horizon's own colour from the lawn's edge outward (alpha per vertex). */
function veilGeometry(edge: number): RingGeometry {
  const g = new RingGeometry(edge * VEIL_INNER, edge * VEIL_OUTER, 64, 8);
  const p = g.attributes.position;
  const alpha = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const t = MathUtils.clamp(
      (Math.hypot(p.getX(i), p.getY(i)) - edge * VEIL_INNER) / (edge * (1 - VEIL_INNER)),
      0,
      1,
    );
    alpha[i] = t * t * (3 - 2 * t);
  }
  g.setAttribute('aAlpha', new BufferAttribute(alpha, 1));
  return g;
}

/** The ring's own material: the same colour path as the sky shader (tone mapping and colour space chunks), so the sky and its haze come out as one colour on screen in every tier. */
const veilMaterial = (): ShaderMaterial =>
  new ShaderMaterial({
    uniforms: { uColor: { value: new Color() } },
    vertexShader:
      'attribute float aAlpha; varying float vAlpha; void main() { vAlpha = aAlpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader:
      'uniform vec3 uColor; varying float vAlpha; void main() { gl_FragColor = vec4(uColor, vAlpha);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    transparent: true,
    depthWrite: false,
  });

function noiseTexture(): DataTexture {
  const t = new DataTexture(
    cloudNoiseTexels(NOISE_SIZE),
    NOISE_SIZE,
    NOISE_SIZE,
    RedFormat,
    UnsignedByteType,
  );
  t.wrapS = t.wrapT = RepeatWrapping;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

function makeMaterial(
  detail: 0 | 1 | 2,
  noise: DataTexture | null,
): { material: ShaderMaterial; shared: SkyUniforms } {
  const shared = makeSkyUniforms();
  const uniforms: Uniforms = {
    uView: shared.uView,
    uProj: shared.uProj,
    uZenith: { value: new Color() },
    uMid: { value: new Color() },
    uHorizon: { value: new Color() },
    uFlash: { value: 0 },
    uStretch: { value: 1 },
    uGlow: { value: new Vector4() },
    uSunDir: { value: new Vector3(0, 1, 0) },
    uSun: { value: new Vector4() },
    uSunDisc: { value: 0 },
    uMoonDir: { value: new Vector3(0, -1, 0) },
    uMoon: { value: new Vector4() },
    uStars: { value: 0 },
    uStarPx: { value: 10 },
    uNoise: { value: noise },
    uDrift: { value: new Vector2() },
    uCloud: { value: 0 },
    uCloudLit: { value: new Color() },
    uCloudShade: { value: new Color() },
  };
  const defines: Record<string, string> = {};
  if (detail >= 1) defines.SKY_GLOW = '1';
  if (detail === 1) defines.SKY_STARS = '1'; // Balanced and up have the real night sky (NightSky) for stars
  if (detail >= 2) defines.SKY_CLOUDS = '1';
  return {
    material: new ShaderMaterial({
      uniforms,
      defines,
      vertexShader: VERT,
      fragmentShader: FRAG,
      depthTest: false,
      depthWrite: false,
      dithering: true,
    }),
    shared,
  };
}

/** Isometric view: tips the synthetic sky camera so the horizon stands where the world ends on screen (`reach` times the lawn's radius: the haze ring's outer edge, or the real surroundings' radius): the sky starts exactly where the ground ends. */
function anchorHorizon(camera: Camera, cx: number, cz: number, reach: number): void {
  camera.getWorldDirection(TMP.forward);
  const run = Math.hypot(TMP.forward.x, TMP.forward.z) || 1;
  const edge = live.worldEdge * reach;
  const ndcY = TMP.edge
    .set(cx + (TMP.forward.x / run) * edge, 0, cz + (TMP.forward.z / run) * edge)
    .project(camera).y;
  live.isoPitch = MathUtils.clamp(Math.atan(-ndcY * Math.tan(ISO_FOV / 2)), -MAX_PITCH, MAX_PITCH);
}

/** What the frame loop reads, written during render. */
type Inputs = {
  elevation: number;
  azimuth: number;
  bearing: number;
  light: boolean;
  reduced: boolean;
  cx: number;
  cz: number;
  covered: boolean;
  moonElevation: number;
};

/**
 * The sky behind the Live (garden) view and the walkthrough: a gradient that follows the sun, the weather, the moon and the theme (src/features/sky/domain/sky-gradient.utils.ts), with a horizon band,
 * sun and moon glows, drifting clouds and stars by tier (`skyBackdrop` knob), drawn as one view-direction shader at the far plane, so it reads as a sky from the isometric camera
 * (horizon where the lawn ends) and from the walker's eyes alike. The lawn melts into the same colour (a haze ring), and the fog and the clear colour take it too (SkyDriver).
 * Costs nothing between frames: uniforms are written in the frame loop (only when a frame is drawn anyway), and it asks for frames only while its own sun is still gliding.
 */
export default function SkyBackdrop({
  cx,
  cz,
  covered,
}: {
  cx: number;
  cz: number;
  covered: boolean;
}) {
  const detail = useKnobs().skyBackdrop;
  const sky = usePreviewSky(useSky());
  const frame = useNightSky();
  const light = useThemeColors().scheme === 'light';
  const reduced = useReducedMotion();
  const bearing = useStore((s) => s.plan.bearing ?? 0);
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);

  const inputs = useRef<Inputs>({
    elevation: 0,
    azimuth: 0,
    bearing: 0,
    light,
    reduced,
    cx,
    cz,
    covered,
    moonElevation: -90,
  });
  inputs.current = {
    elevation: sky.elevation,
    azimuth: sky.azimuth,
    bearing,
    light,
    reduced,
    cx,
    cz,
    covered,
    moonElevation: frame.moon?.alt ?? -90,
  };
  const moonDir = useRef(new Vector3(0, -1, 0));
  const state = useRef({
    elevation: sky.elevation,
    azimuth: sky.azimuth,
    drift: new Vector2(),
    first: true,
  });
  const look = useMemo(makeSkyLook, []);

  const noise = useMemo(() => (detail >= 2 ? noiseTexture() : null), [detail]);
  const { material, shared } = useMemo(() => makeMaterial(detail, noise), [detail, noise]);
  const geometry = useMemo(triangle, []);
  const veilGeo = useMemo(() => veilGeometry(live.worldEdge), []);
  const veilMat = useMemo(veilMaterial, []);
  const mesh = useRef<Mesh>(null);
  useEffect(() => () => noise?.dispose(), [noise]);
  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => veilGeo.dispose(), [veilGeo]);
  useEffect(() => () => veilMat.dispose(), [veilMat]);

  useEffect(() => {
    const m = frame.moon;
    if (m)
      moonDir.current.set(
        Math.sin((m.az - bearing) * RAD) * Math.cos(m.alt * RAD),
        Math.sin(m.alt * RAD),
        -Math.cos((m.az - bearing) * RAD) * Math.cos(m.alt * RAD),
      );
    invalidate(); // the scene may be idling between frames: one drawn frame shows a new moon position, theme or tier
  }, [frame, bearing, light, detail, invalidate]);
  useEffect(() => () => void (live.isoPitch = (18 * Math.PI) / 180), []); // NightSky's own horizon again when the garden sky goes away

  useEffect(() => {
    const m = mesh.current;
    if (!m) return;
    m.onBeforeRender = (renderer: WebGLRenderer, _s, camera) => {
      const u = material.uniforms;
      if (isOrtho(camera))
        anchorHorizon(
          camera,
          inputs.current.cx,
          inputs.current.cz,
          inputs.current.covered ? 1 : VEIL_OUTER,
        );
      followCamera(shared, camera);
      renderer.getDrawingBufferSize(TMP.size);
      u.uStarPx.value = Math.max(1, ((TMP.size.y / 2) * u.uProj.value.elements[5]) / STAR_CELLS);
      u.uStretch.value = isOrtho(camera) ? ISO_STRETCH : 1;
      material.uniformsNeedUpdate = true;
    };
    return () => void (m.onBeforeRender = () => {});
  }, [material, shared]);

  useFrame((_, rawDt) => {
    const s = inputs.current;
    const st = state.current;
    const dt = Math.min(rawDt, 0.1);
    const rate = st.first ? 1000 : FOLLOW_RATE;
    st.first = false;
    const dAz = ((s.azimuth - st.azimuth + 540) % 360) - 180; // the short way round
    st.elevation = damp(st.elevation, s.elevation, rate, dt);
    st.azimuth = (((st.azimuth + damp(0, dAz, rate, dt)) % 360) + 360) % 360;
    if (Math.abs(s.elevation - st.elevation) > 0.05 || Math.abs(dAz) > 0.05) keepAlive(false); // our own glide to a new sun: the lighting's frames are not guaranteed to outlast it

    skyLook(
      {
        sunElevation: st.elevation,
        daylight: live.daylight,
        cloud: live.cloud,
        rain: live.rain,
        snow: live.snow,
        fog: live.fog,
        moonElevation: s.moonElevation,
        moonIllumination: live.moon,
        light: s.light,
      },
      look,
    );
    setRgb(live.skyShown, look.horizon);
    setPre(live.skyHorizon, look.horizon);

    const u = material.uniforms;
    setPre(u.uZenith.value, look.zenith);
    setPre(u.uMid.value, look.mid);
    u.uHorizon.value.copy(live.skyHorizon);
    u.uFlash.value = live.flash * 0.35;
    if (detail >= 1) {
      const az = (st.azimuth - s.bearing) * RAD;
      const el = st.elevation * RAD;
      u.uSunDir.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
      setRgba(u.uGlow.value, look.glow, look.glowAmount, true);
      setRgba(u.uSun.value, look.sunGlow, look.sunGlowAmount, false);
      u.uSunDisc.value = look.sunDisc;
      u.uMoonDir.value.copy(moonDir.current);
      setRgba(u.uMoon.value, look.moonGlow, look.moonGlowAmount, false);
      u.uStars.value = look.stars;
    }
    if (detail >= 2) {
      u.uCloud.value = look.cloudCover;
      setPre(u.uCloudLit.value, look.cloudLit);
      setPre(u.uCloudShade.value, look.cloudShade);
      if (!s.reduced) {
        // drifts with the wind, only ever while frames are drawn anyway (no keepAlive): a still sky between frames costs nothing
        const k = DRIFT_SPEED * (1 + 0.15 * live.wind) * dt;
        st.drift.x = (st.drift.x + live.windX * k) % 1;
        st.drift.y = (st.drift.y + live.windZ * k) % 1;
      }
      u.uDrift.value.copy(st.drift);
    }
    if (mesh.current)
      mesh.current.visible = !scene.background || (scene.background as Color).isColor === true; // a chosen real sky (HdriEnv) shown as the background stays on top
    veilMat.uniforms.uColor.value.copy(live.skyHorizon);
  });

  return (
    <>
      <mesh
        ref={mesh}
        geometry={geometry}
        material={material}
        renderOrder={-20}
        frustumCulled={false}
        raycast={() => null}
      />
      {!covered && (
        <mesh
          geometry={veilGeo}
          material={veilMat}
          position={[cx, 0.02, cz]}
          rotation={[-Math.PI / 2, 0, 0]}
          renderOrder={2}
          raycast={() => null}
        />
      )}
    </>
  );
}
