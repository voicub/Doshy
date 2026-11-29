import { Object3D } from 'three';
import { PRIORITY } from '@/features/scene3d/domain/declutter-marker.constants';
import type { Entry } from '@/features/scene3d/presentation/declutter-markers.registry';

/** What an element's `style` and `classList` do for the layout code, with the writes kept for the test to read. */
export type FakeHost = {
  style: Record<string, string>;
  classes: Set<string>;
  classList: { toggle: (name: string, force?: boolean) => boolean };
};

export const makeFakeHost = (): FakeHost => {
  const classes = new Set<string>();
  return {
    style: { transform: '', zIndex: '', visibility: 'hidden', display: '' },
    classes,
    classList: {
      toggle: (name, force) => {
        const on = force ?? !classes.has(name);
        if (on) classes.add(name);
        else classes.delete(name);
        return on;
      },
    },
  };
};

/** An SVG node: the attributes set on it are recorded. */
export type FakeSvg = {
  attrs: Record<string, string>;
  setAttribute: (k: string, v: string) => void;
};

export const makeFakeSvg = (): FakeSvg => {
  const attrs: Record<string, string> = {};
  return { attrs, setAttribute: (k: string, v: string) => void (attrs[k] = v) };
};

export type FakeEntry = {
  entry: Entry;
  host: FakeHost;
  leader: FakeHost;
  line: FakeSvg;
  dot: FakeSvg;
};

/** A marker entry with stand-in DOM nodes (the layout code only touches style, classList and attributes). */
export function makeDeclutterEntry(id: string, overrides: Partial<Entry> = {}): FakeEntry {
  const host = makeFakeHost();
  const leader = makeFakeHost();
  const line = makeFakeSvg();
  const dot = makeFakeSvg();
  const entry = {
    id,
    host: host as unknown as HTMLDivElement,
    body: {} as HTMLDivElement,
    pip: {} as HTMLButtonElement,
    g: leader as unknown as SVGGElement,
    line: line as unknown as SVGLineElement,
    dot: dot as unknown as SVGCircleElement,
    obj: null,
    kind: 'badge',
    priority: PRIORITY.badge,
    alert: false,
    w: 72,
    h: 24,
    wx: NaN,
    wy: NaN,
    wz: NaN,
    tx: NaN,
    ty: NaN,
    lw: 0,
    lh: 0,
    sx: 0,
    sy: 0,
    occ: false,
    occV: -1,
    inView: false,
    seen: false,
    vis: false,
    cDot: false,
    aDot: false,
    cFan: false,
    cLead: false,
    cOpen: false,
    aOpen: false,
    z: -1,
    anchor: { id, x: 0, y: 0, ax: 0, ay: 0, w: 0, h: 0, priority: 0 },
    ...overrides,
  } satisfies Entry;
  return { entry, host, leader, line, dot };
}

/** A marker anchor object at a world position. */
export function anchorAt(x: number, y: number, z: number, parent?: Object3D): Object3D {
  const o = new Object3D();
  o.position.set(x, y, z);
  parent?.add(o);
  (parent ?? o).updateMatrixWorld(true);
  return o;
}
