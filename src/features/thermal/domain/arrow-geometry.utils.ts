// Flat arrows lying on a floor, as one merged buffer (the draught illustration of the leak layer). Pure: typed arrays only.
export type ArrowSpec = { from: { x: number; y: number }; to: { x: number; y: number } };
export type ArrowBuffers = { positions: Float32Array; index: Uint32Array };

/** Arrows above the wash (0.1) and the room tint (0.088). */
export const ARROW_Y = 0.14;
const SHAFT = 0.035;
const HEAD_W = 0.11;
const HEAD_L = 0.2;

/** Seven vertices per arrow: four for the shaft, three for the head. An arrow shorter than its head is only a head. */
export function arrowGeometry(arrows: readonly ArrowSpec[]): ArrowBuffers {
  const list = arrows.filter((a) => Math.hypot(a.to.x - a.from.x, a.to.y - a.from.y) > 0.02);
  const positions = new Float32Array(list.length * 21);
  const index = new Uint32Array(list.length * 9);
  list.forEach((a, i) => {
    const dx = a.to.x - a.from.x;
    const dy = a.to.y - a.from.y;
    const len = Math.hypot(dx, dy);
    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;
    const head = Math.min(HEAD_L, len);
    const bx = a.to.x - ux * head; // where the shaft ends and the head begins
    const by = a.to.y - uy * head;
    const v: [number, number][] = [
      [a.from.x + nx * SHAFT, a.from.y + ny * SHAFT],
      [a.from.x - nx * SHAFT, a.from.y - ny * SHAFT],
      [bx - nx * SHAFT, by - ny * SHAFT],
      [bx + nx * SHAFT, by + ny * SHAFT],
      [bx + nx * HEAD_W, by + ny * HEAD_W],
      [bx - nx * HEAD_W, by - ny * HEAD_W],
      [a.to.x, a.to.y],
    ];
    v.forEach(([x, z], k) => positions.set([x, ARROW_Y, z], i * 21 + k * 3));
    const o = i * 7;
    index.set([o, o + 1, o + 2, o, o + 2, o + 3, o + 4, o + 5, o + 6], i * 9);
  });
  return { positions, index };
}
