import { Color, Vector3 } from 'three';
import { makeLook } from '@/features/scene3d/domain/look.utils';

/**
 * The sky as the renderer sees it this frame: a mutable singleton written once per frame by SkyDriver
 * and read imperatively (useFrame) by lights, post-processing, shafts, dust, clouds and weather.
 * Nothing here is React state, so a changing sky never re-renders the scene.
 */
export const live = {
  /** damped 0 night .. 1 day */
  daylight: 0,
  /** damped 0..1 lit share of the moon: scales and tints the moonlight at night (see moonGain in src/features/sky/domain/moon.utils.ts) */
  moon: 0.5,
  /** unit vector from the flat towards the light (sun, moon at night); x east, y up, -z north */
  sunDir: new Vector3(0.4, 0.8, 0.3).normalize(),
  /** blended look with cloud, fog and lightning already applied */
  look: makeLook(),
  cloud: 0,
  rain: 0, // 0..1 streak density
  pour: 0, // 0..1 how hard (streak length / speed)
  snow: 0,
  fog: 0,
  wet: 0, // ground wetness
  snowCover: 0,
  flash: 0, // lightning 0..1
  wind: 0, // m/s
  /** 0..1 slow gust factor (see gustAt in src/features/weather/domain/wind.utils.ts): strong gusts only when it is windy */
  gust: 0,
  /** advances with the wind speed, so sway speeds up and slows down without ever jumping */
  windPhase: 0,
  /** unit horizontal direction the wind blows TOWARDS (x east, z south) */
  windX: 1,
  windZ: 0,
  fogColor: new Color('#0c1016'),
  /** the sky's horizon colour as a material before tone mapping sees it (written by SkyBackdrop in the garden; the far-world fade and the haze ring take it, so ground, haze and sky meet without a seam) */
  skyHorizon: new Color('#0c1016'),
  /** the same colour as it appears on screen (what the sky is drawn to look like): the fog's and the clear colour's in a view drawn straight to the screen, where tone mapping does not touch them */
  skyShown: new Color('#0c1016'),
  /** how far (m) from the site the world stays visible before it has faded into the horizon haze: the garden's lawn, or the real surroundings' radius */
  worldEdge: 70,
  /** isometric view only: how far the synthetic sky camera is tipped up (rad). The horizon line stands where the world's far edge is on screen (SkyBackdrop), and the stars (NightSky) follow it. */
  isoPitch: (18 * Math.PI) / 180,
  rainColor: new Color('#8ea3c4'),
};
