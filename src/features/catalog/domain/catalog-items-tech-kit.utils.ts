// Shared builders for the standalone electronics in catalog-items-tech-*.utils.ts: a Def whose size is measured from its own parts, and a flat panel (monitor, TV, laptop lid, tablet).
import type { Category, Def, Part } from './catalog.utils';
import { bounds } from './part-kit.utils';
import { b, PLASTIC, type Opt } from './parts-kit.utils';

/** An off screen. The linked Home Assistant entity recolours every `glow` part, so a screen only needs a dark base colour. */
export const SCREEN = '#101318';
/** Status lights use the same pale blue as the existing devices (ap_router, ap_speaker_smart). */
export const LED = '#7ad1ff';

const mm = (n: number) => Math.round(n * 1000) / 1000;

type Opts = { perch?: false; light?: Def['light'] };

/**
 * A library Def whose w, d, h come from the silhouette parts (the golden size test checks them anyway), centred on the footprint in x and z.
 * `{wd}` in the label becomes "W x D" in cm. Everything perches on a surface unless `perch: false` (floor standing: towers, big speakers).
 * `light` makes a linked media player or switch light the room with its screen (src/features/scene3d/domain/point-shadow.utils.ts).
 */
export function tech(label: string, cat: Category, tags: string, parts: Part[], o: Opts = {}): Def {
  const k = bounds(parts.filter((p) => !p.detail));
  const dx = (k.x0 + k.x1) / 2;
  const dz = (k.z0 + k.z1) / 2;
  const w = mm(k.x1 - k.x0);
  const d = mm(k.z1 - k.z0);
  return {
    label: label.replace('{wd}', `${Math.round(w * 100)} x ${Math.round(d * 100)}`),
    brand: 'Generic',
    cat,
    w,
    d,
    h: mm(k.y1),
    parts: parts.map((p) => ({ ...p, p: [mm(p.p[0] - dx), p.p[1], mm(p.p[2] - dz)] })),
    ...(o.perch === false ? {} : { perch: true as const }),
    ...(o.light ? { light: o.light } : {}),
    tags,
  };
}

type Head = {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  body: string;
  t?: number; // shell thickness
  bz?: number; // side and top bezel
  chin?: number; // bottom bezel
  screen?: string; // off colour of the panel (e-ink is pale grey)
  bulge?: number; // depth of the rear housing (0 = none: tablets, laptop lids)
  yaw?: number; // turned about y (curved and angled panels) or tipped back about x (pitch): one of the two
  pitch?: number;
};

/** A flat screen centred on (x, y, z): shell, glowing panel in front and a rear housing. Layers keep their place when the panel is yawed or tipped. */
export function head(o: Head): Part[] {
  const { x, y, z, w, h, body, t = 0.024, bz = 0.007, chin = 0.015, bulge = 0.02 } = o;
  const yaw = o.yaw ?? 0;
  const pitch = o.pitch ?? 0;
  const r: [number, number, number] | undefined = yaw || pitch ? [pitch, yaw, 0] : undefined;
  const at = (dy: number, dz: number): [number, number, number] => [
    x + dz * Math.sin(yaw),
    y + dy * Math.cos(pitch) - dz * Math.sin(pitch),
    z + dz * Math.cos(yaw) * Math.cos(pitch) + dy * Math.sin(pitch),
  ];
  const put = (dy: number, dz: number, sx: number, sy: number, sz: number, c: string, f?: Opt) =>
    b(...at(dy, dz), sx, sy, sz, c, { ...f, ...(r ? { r } : {}) });
  return [
    put(0, 0, w, h, t, body, PLASTIC),
    put((chin - bz) / 2, t / 2 - 0.0005, w - 2 * bz, h - chin - bz, 0.004, o.screen ?? SCREEN, {
      glow: true,
      rough: 0.08,
    }),
    ...(bulge ? [put(h * 0.04, -t / 2 - bulge / 2, w * 0.42, h * 0.5, bulge, body, PLASTIC)] : []),
  ];
}

/** A bar between two points in the side view, (z, y) each, centred on x: props a tipped panel against its stand (portable monitor, tablet, phone). */
export function strut(
  x: number,
  [z0, y0]: [number, number],
  [z1, y1]: [number, number],
  sx: number,
  sz: number,
  c: string,
  o?: Opt,
): Part {
  return b(x, (y0 + y1) / 2, (z0 + z1) / 2, sx, Math.hypot(z1 - z0, y1 - y0), sz, c, {
    ...o,
    r: [Math.atan2(z1 - z0, y1 - y0), 0, 0],
  });
}
