// Where the status LEDs of a piece of rack equipment are, derived from its role and size. The catalog builders (catalog-rack-gear-kit.utils.ts) read the same layout
// to put a dark housing under every LED, so the glowing quad of the 3D rig always sits on a real part of the faceplate.
// Frame: the equipment Def's own (footprint centre is the origin, y from 0 to h, faceplate at z = d / 2). Metres.
import type { Def } from '@/features/catalog/domain/catalog.utils';
import type { GearSpec } from './rack.model';

export type LedKind = 'power' | 'activity' | 'link' | 'drive' | 'alert' | 'battery';
/** `i` = the index among the LEDs of the same kind (a link LED is the port number, a drive LED the bay number); `p` = centre of the quad; `s` = [w, h]. */
export type GearLed = {
  kind: LedKind;
  i: number;
  p: [number, number, number];
  s: [number, number];
};
type Cell = { x: number; y: number };

export const LED_SIZE: [number, number] = [0.003, 0.002];
/** The quad floats this far in front of the faceplate. */
export const LED_LIFT = 0.0005;
export const MAX_LEDS = 60;
/** One LED per port, no more: a 48 port switch is the largest. */
export const PORT_LED_CAP = 48;
export const PORT_PITCH = 0.0155;
export const PORT_W = 0.0135;
export const PORT_H = 0.0125;
/** How far above a port's centre its link LED sits. */
const LED_ABOVE_PORT = 0.0105;
const PORTS_PER_ROW = 24;

/** Ports of a switch, router or patch panel as centres from the plate's centre: one row on a 1U plate, two rows on a taller one. */
export function portCells(ports: number, w: number, h: number): Cell[] {
  const rows = h > 0.06 ? 2 : 1;
  const per = Math.min(PORTS_PER_ROW, Math.ceil(ports / rows));
  const x0 = -w / 2 + (w > 0.4 ? 0.045 : 0.03) + PORT_W / 2;
  const rowY = rows === 1 ? [-0.004] : [0.016, -0.018];
  return Array.from({ length: ports }, (_, i) => ({
    x: x0 + (i % per) * PORT_PITCH,
    y: rowY[Math.floor(i / per)] ?? rowY[rowY.length - 1],
  }));
}

/** Drive bays of a NAS on the left of the plate, the controls take the right 5 cm. Rows by height: 1U one, 2U two (three from 9 bays), 3U and up four. */
export function bayCells(drives: number, w: number, h: number) {
  const rows = h < 0.06 ? 1 : h < 0.1 ? (drives > 8 ? 3 : 2) : 4;
  const cols = Math.ceil(drives / rows);
  const areaW = w - 0.015 - 0.055;
  const areaH = h - 0.008;
  const cw = areaW / cols;
  const ch = areaH / rows;
  const cells: Cell[] = Array.from({ length: drives }, (_, i) => ({
    x: -w / 2 + 0.015 + cw * ((i % cols) + 0.5),
    y: areaH / 2 - ch * (Math.floor(i / cols) + 0.5),
  }));
  return { cells, cw, ch };
}

/** Boards of a Pi tray side by side: slot centres across the plate and the slot width. */
export function piSlots(n: number, w: number) {
  const sw = (w - 0.04) / n;
  return { xs: Array.from({ length: n }, (_, i) => -w / 2 + 0.02 + sw * (i + 0.5)), sw };
}

const collector = (h: number, d: number) => {
  const z = d / 2 + LED_LIFT;
  const out: GearLed[] = [];
  const add = (kind: LedKind, x: number, y: number) =>
    out.push({
      kind,
      i: out.filter((l) => l.kind === kind).length,
      p: [x, h / 2 + y, z],
      s: LED_SIZE,
    });
  return { out, add };
};

/** LEDs of a piece, computed from its role (what each role shows is in the table of rack-manager.md). */
export function ledsOf(g: GearSpec, w: number, h: number, d: number): GearLed[] {
  const { out, add } = collector(h, d);
  const left = -w / 2 + 0.02;
  switch (g.role) {
    case 'server':
      add('power', w / 2 - 0.036, 0);
      add('activity', w / 2 - 0.026, 0);
      add('alert', w / 2 - 0.016, 0);
      break;
    case 'router':
    case 'switch':
      add('power', left, 0);
      portCells(Math.min(g.ports ?? 0, PORT_LED_CAP), w, h).forEach((c) =>
        add('link', c.x, c.y + LED_ABOVE_PORT),
      );
      break;
    case 'nas': {
      const { cells, cw, ch } = bayCells(g.drives ?? 0, w, h);
      cells.forEach((c) => add('drive', c.x + cw / 2 - 0.012, c.y - ch / 2 + 0.006));
      add('power', w / 2 - 0.03, 0.01);
      add('activity', w / 2 - 0.03, -0.01);
      break;
    }
    case 'ups':
      for (let i = 0; i < 5; i++) add('battery', w / 2 - 0.13 + i * 0.014, 0.014);
      add('power', w / 2 - 0.045, -0.014);
      add('alert', w / 2 - 0.03, -0.014);
      break;
    case 'pdu':
      // a vertical PDU shows its LED near the top end, a horizontal one at the left
      if (g.u === 0) add('power', 0, h / 2 - 0.04);
      else add('power', left, 0);
      break;
    case 'pi':
      piSlots(g.ports ?? 1, w).xs.forEach((x) => {
        add('power', x - 0.006, 0.006);
        add('activity', x + 0.006, 0.006);
      });
      break;
    case 'kvm':
    case 'fan':
    case 'fiber':
    case 'ap':
    case 'unknown':
      add('power', left, 0);
      break;
    default:
      break;
  }
  return out;
}

const memo = new WeakMap<Def, GearLed[]>();

/** The LEDs of an equipment Def (empty for anything that is not equipment). Memoised per Def. */
export function gearLeds(def: Def): GearLed[] {
  if (!def.gear) return [];
  const hit = memo.get(def);
  if (hit) return hit;
  const leds = ledsOf(def.gear, def.w, def.h, def.d);
  memo.set(def, leds);
  return leds;
}

export const ledCount = (def: Def): number => gearLeds(def).length;
