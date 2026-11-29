import type { Object3D } from 'three';
import type { Anchor } from '@/features/scene3d/domain/declutter.utils';
import { PRIORITY, type MarkerKind } from '@/features/scene3d/domain/declutter-marker.constants';

export type Entry = {
  id: string;
  host: HTMLDivElement;
  body: HTMLDivElement;
  pip: HTMLButtonElement;
  g: SVGGElement; // leader line + anchor dot
  line: SVGLineElement;
  dot: SVGCircleElement;
  obj: Object3D | null;
  kind: MarkerKind;
  priority: number;
  alert: boolean;
  dotColor?: string;
  group?: string;
  // measured full size
  w: number;
  h: number;
  // runtime
  room?: string;
  // world position the room was last worked out for
  wx: number;
  wy: number;
  wz: number;
  tx: number; // transform last written
  ty: number;
  lw: number; // full size the last frame saw
  lh: number;
  sx: number;
  sy: number;
  anchor: Anchor; // what the engine sees, rewritten in place each frame
  occ: boolean; // behind a wall as seen from the camera
  occV: number; // sight-line version `occ` was worked out for
  inView: boolean; // passed the culls last frame
  seen: boolean; // shown right now (a member folded into a closed cluster is in view but not shown)
  vis: boolean;
  cDot: boolean; // wanted: a dot
  aDot: boolean; // applied to the DOM
  cFan: boolean;
  cLead: boolean;
  cOpen: boolean;
  aOpen: boolean;
  z: number;
};

export const SVG = 'http://www.w3.org/2000/svg';
export const entries = new Set<Entry>();
export const sizes = new WeakMap<Element, Entry>();
/** What the user opened: a calm sensor shown in full, or a cluster fanned out. Cleared by a tap elsewhere or Escape. */
export const ui: { open: string | null; expanded: string | null } = { open: null, expanded: null };

let ro: ResizeObserver | null = null;
export function observe(e: Entry) {
  ro ??= new ResizeObserver((list) => {
    for (const r of list) {
      const en = sizes.get(r.target);
      const b = r.borderBoxSize?.[0];
      if (en && b && b.inlineSize > 0 && b.blockSize > 0)
        ((en.w = b.inlineSize), (en.h = b.blockSize)); // hidden (a dot) reads 0: keep the last full size
    }
  });
  sizes.set(e.body, e);
  ro.observe(e.body);
}

/** Stops measuring a marker's body (the marker unmounted). */
export function unobserve(e: Entry) {
  ro?.unobserve(e.body);
}

/** The layer element inside the canvas wrapper (made on first use, so markers and the layer can mount in any order). */
export function layerOf(parent: HTMLElement) {
  let el = parent.querySelector<HTMLElement>(':scope > .dc-layer');
  if (!el) {
    el = document.createElement('div');
    el.className = 'dc-layer';
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', 'dc-leaders');
    svg.setAttribute('aria-hidden', 'true');
    el.appendChild(svg);
    parent.appendChild(el);
  }
  return el;
}
export const leadersOf = (layer: HTMLElement) => layer.firstElementChild as SVGSVGElement;

export type Leader = { g: SVGGElement; line: SVGLineElement; dot: SVGCircleElement };

export function makeLeader(): Leader {
  const g = document.createElementNS(SVG, 'g');
  const line = document.createElementNS(SVG, 'line');
  const dot = document.createElementNS(SVG, 'circle');
  dot.setAttribute('r', '2.5');
  g.append(line, dot);
  g.style.display = 'none';
  return { g, line, dot };
}

export function makeEntry(id: string): Entry {
  const host = document.createElement('div');
  host.className = 'dc-host';
  const body = document.createElement('div');
  body.className = 'dc-body';
  const pip = document.createElement('button');
  pip.type = 'button';
  pip.className = 'dc-pip';
  host.append(body, pip);
  const e: Entry = {
    id,
    host,
    body,
    pip,
    ...makeLeader(),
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
    vis: true,
    cDot: false,
    aDot: false,
    cFan: false,
    cLead: false,
    cOpen: false,
    aOpen: false,
    z: -1,
    anchor: { id, x: 0, y: 0, ax: 0, ay: 0, w: 0, h: 0, priority: 0 },
  };
  pip.addEventListener('click', () => void (ui.open = id));
  host.style.visibility = 'hidden';
  e.vis = false;
  return e;
}

export type ClusterEl = Leader & {
  btn: HTMLButtonElement;
  n: number;
  open: boolean;
  live: boolean;
  tx: number;
  ty: number;
};
export const clusterEls = new Map<string, ClusterEl>();

export function clusterEl(layer: HTMLElement, key: string): ClusterEl {
  let c = clusterEls.get(key);
  if (!c) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dc-cluster';
    btn.addEventListener('click', () => void (ui.expanded = ui.expanded === key ? null : key));
    layer.appendChild(btn);
    const l = makeLeader();
    leadersOf(layer).appendChild(l.g);
    c = { ...l, btn, n: -1, open: false, live: true, tx: NaN, ty: NaN };
    clusterEls.set(key, c);
  }
  return c;
}
