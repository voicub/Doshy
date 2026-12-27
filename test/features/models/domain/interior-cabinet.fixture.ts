import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  type BufferGeometry,
  type Material,
} from 'three';

/** A wardrobe-like carcass 1 m wide, 2 m tall, 0.5 m deep with thin (2 cm) walls, centred on the origin. */
const W = 1;
const H = 2;
const D = 0.5;
const T = 0.02;

const opaque = new MeshStandardMaterial({ name: 'white' });

function part(
  name: string,
  geometry: BufferGeometry,
  at: [number, number, number],
  material: Material = opaque,
): Mesh {
  const m = new Mesh(geometry, material);
  m.name = name;
  m.position.set(...at);
  return m;
}

const panel = (name: string, size: [number, number, number], at: [number, number, number]) =>
  part(name, new BoxGeometry(...size), at);

/** The six walls; `front: false` leaves the front open. */
export function carcass(front = true): Mesh[] {
  const walls = [
    panel('shell-left', [T, H, D], [-W / 2 + T / 2, 0, 0]),
    panel('shell-right', [T, H, D], [W / 2 - T / 2, 0, 0]),
    panel('shell-top', [W, T, D], [0, H / 2 - T / 2, 0]),
    panel('shell-bottom', [W, T, D], [0, -H / 2 + T / 2, 0]),
    panel('shell-back', [W, H, T], [0, 0, -D / 2 + T / 2]),
  ];
  return front ? [...walls, panel('shell-front', [W, H, T], [0, 0, D / 2 - T / 2])] : walls;
}

/** A drawer: an open topped box of five thin panels (0.8 x 0.3 x 0.4) with a 2 cm clearance to the front. */
export function drawer(): Mesh[] {
  const [w, h, d, y] = [0.8, 0.3, 0.4, -0.5];
  return [
    panel('drawer-bottom', [w, T, d], [0, y - h / 2, 0]),
    panel('drawer-left', [T, h, d], [-w / 2, y, 0]),
    panel('drawer-right', [T, h, d], [w / 2, y, 0]),
    panel('drawer-back', [w, h, T], [0, y, -d / 2]),
    panel('drawer-front', [w, h, T], [0, y, d / 2]),
  ];
}

export const screw = () => part('screw', new CylinderGeometry(0.01, 0.01, 0.05, 8), [0.2, 0.4, 0]);
export const shelf = () => panel('shelf', [W - 2 * T, T, D - 2 * T], [0, 0.4, 0]);
/** A handle on the outside of the front wall. */
export const handle = () => panel('handle', [0.1, 0.02, 0.03], [0, 0.6, D / 2 + 0.015]);

export const cabinet = (parts: Mesh[]): Group => {
  const g = new Group();
  g.add(...parts);
  return g;
};

export const names = (g: { children: { name: string }[] }) => g.children.map((c) => c.name);
