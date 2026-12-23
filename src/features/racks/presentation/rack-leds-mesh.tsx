'use client';
import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import type { InstancedMesh } from 'three';
import { Color, Matrix4, MeshBasicMaterial, PlaneGeometry, Quaternion, Vector3 } from 'three';
import { useReducedMotion } from '@/core/hooks/use-reduced-motion';
import { useThemeColors } from '@/core/hooks/use-theme-colors';
import { useKnobs } from '@/core/lib/quality.store';
import { useRackUi } from '@/features/racks/application/rack-ui.store';
import {
  ledLook,
  rackLedPlaces,
  type LedCtx,
  type LedPlace,
  type LedTone,
} from '@/features/racks/domain/rack-rig-led.utils';
import type { RigGear } from '@/features/racks/domain/rack-rig-gear.utils';
import type { GearLive, RackLive } from '@/features/racks/domain/rack-rig-live.utils';
import type { RackSpec } from '@/features/racks/domain/rack.model';

/** How often a blinking LED is repainted (ms): a timer that exists only while something blinks, not a frame loop. */
const BLINK_MS = 160;
/** A locating piece flips every this many blink ticks (about 1 Hz: slow enough to be safe to look at). */
const LOCATE_TICKS = 3;
/** Lit LEDs are brighter than 1 where the post stack has bloom (its threshold is 1), so they glow. */
const BLOOM_GAIN = 2.4;
const OFF = '#1a1c20';
const IDLE = '#5a6070';
const HOT = '#d8f8ff';

const geometry = new PlaneGeometry(1, 1);
// toneMapped false: the colours are the LED's own light, not a surface; a hair of depth offset keeps the quad clear of the faceplate it floats 0.5 mm over
const material = new MeshBasicMaterial({
  toneMapped: false,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -2,
});
const noRaycast = () => null;
const SPIN = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI);
const tmp = new Color();
const m4 = new Matrix4();
const at = new Vector3();
const one = new Quaternion();
const scale = new Vector3();
const UNKNOWN: GearLive = { status: 'unknown', activity: 0, fan: false };

/** The theme's own status colours as the LED tones (theme tokens only, read once per theme change). */
function paletteOf(t: {
  ok: string;
  warn: string;
  bad: string;
  accent: string;
}): Record<LedTone, Color> {
  return {
    ok: new Color(t.ok),
    warn: new Color(t.warn),
    bad: new Color(t.bad),
    info: new Color(t.accent),
    off: new Color(OFF),
    idle: new Color(IDLE),
    hot: new Color(HOT),
  };
}

function place(mesh: InstancedMesh, places: readonly LedPlace[]) {
  places.forEach((p, k) => {
    at.set(...p.pos);
    scale.set(p.size[0], p.size[1], 1);
    m4.compose(at, p.rot === 180 ? SPIN : one, scale);
    mesh.setMatrixAt(k, m4);
  });
  mesh.instanceMatrix.needsUpdate = true;
}

/**
 * Every status LED of a rack in ONE instanced mesh (one draw call). The instance matrices are set when the piece list changes; the colours only when the live signature
 * changes, the theme changes, or while a piece blinks (a low rate timer that exists only then). Eco, Light and reduced motion: LEDs are lit and still.
 */
export default function RackLedsMesh({
  spec,
  gear,
  live,
}: {
  spec: RackSpec;
  gear: readonly RigGear[];
  live: RackLive;
}) {
  const knobs = useKnobs();
  const reduced = useReducedMotion();
  const theme = useThemeColors();
  const invalidate = useThree((s) => s.invalidate);
  const mesh = useRef<InstancedMesh>(null);
  const places = useMemo(() => rackLedPlaces(spec, gear), [spec, gear]);
  const palette = useMemo(() => paletteOf(theme), [theme]);
  const blink = knobs.ambient && !reduced;
  const gain = knobs.fx === 'film' ? BLOOM_GAIN : 1;
  const locate = useRackUi((s) =>
    s.locate && gear.some((g) => g.id === s.locate?.id) ? s.locate : null,
  );
  const busy = blink && live.gear.some((g) => g.status === 'on' && g.activity > 0);

  useLayoutEffect(() => {
    if (mesh.current) place(mesh.current, places);
  }, [places]);

  useEffect(() => {
    const m = mesh.current;
    if (!m) return undefined;
    const locatingDev = locate ? gear.findIndex((g) => g.id === locate.id) : -1;
    const paint = (tick: number) => {
      const flashing = !!locate && Date.now() < locate.until;
      const ctx = (dev: number): LedCtx => {
        const g = live.gear[dev] ?? UNKNOWN;
        const here = flashing && dev === locatingDev;
        return {
          status: g.status,
          activity: g.activity,
          bars: g.bars,
          blink,
          tick: here ? Math.floor(tick / LOCATE_TICKS) : tick,
          locating: here,
        };
      };
      const ctxs = gear.map((_, dev) => ctx(dev));
      places.forEach((p, k) => {
        const look = ledLook(p.kind, p.i, ctxs[p.dev]);
        tmp.copy(palette[look.tone]);
        if (look.tone !== 'off') tmp.multiplyScalar(look.k * (look.tone === 'idle' ? 1 : gain));
        m.setColorAt(k, tmp);
      });
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      invalidate();
    };
    paint(0);
    const flashing = !!locate && Date.now() < locate.until;
    if (!busy && !flashing) return undefined;
    let tick = 0;
    const timer = setInterval(() => {
      if (document.hidden) return;
      paint(++tick);
      if (!busy && !(locate && Date.now() < locate.until)) clearInterval(timer); // the locate ran out: the last paint put the colours back
    }, BLINK_MS);
    return () => clearInterval(timer);
  }, [places, live, palette, blink, gain, busy, locate, gear, invalidate]);

  if (!places.length) return null;
  return (
    <instancedMesh
      key={places.length}
      ref={mesh}
      args={[geometry, material, places.length]}
      frustumCulled={false}
      raycast={noRaycast}
    />
  );
}
