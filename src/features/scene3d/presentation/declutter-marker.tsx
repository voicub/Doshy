'use client';
import { useThree } from '@react-three/fiber';
import { useEffect, useId, useMemo, useRef, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { Object3D } from 'three';
import {
  ALERT_BOOST,
  PRIORITY,
  type MarkerKind,
} from '@/features/scene3d/domain/declutter-marker.constants';
import {
  entries,
  layerOf,
  leadersOf,
  makeEntry,
  observe,
  unobserve,
} from './declutter-markers.registry';
import './declutter-layer.css';

/**
 * Every floating device label of the 3D scene (rings, badges, chips, link marks, flow labels) is a <Marker>. Markers only register
 * themselves; the one <DeclutterLayer> projects them all each frame, runs src/features/scene3d/domain/declutter.utils.ts and writes the positions straight to the DOM
 * (no React render per frame). It also culls what is off screen or on a hidden storey, shrinks calm sensors to dots until you zoom in or
 * focus the room, folds piles into numbered cluster markers, and draws leader lines from displaced labels back to their devices.
 */

type MarkerProps = {
  /** World position (metres) the label points at; give it the point above the device. */
  position: [number, number, number];
  kind: MarkerKind;
  children: ReactNode;
  /** Stable id (an item id plus a role); the cluster keys and the user's opened cluster follow it across re-renders. */
  id?: string;
  /** Leak, smoke, an open door, an error: never clustered, never collapsed, always on top. */
  alert?: boolean;
  /** Set (a colour) while the label is calm and may shrink to a status dot; leave undefined when its state is worth reading. */
  dot?: string;
  /** What the dot says to a screen reader / tooltip ("Temperature 21.5 C"). */
  label?: string;
  /** Overrides the room the label is grouped under (default: the room under it). */
  group?: string;
};

/**
 * A floating label pinned to a 3D position, managed by DeclutterLayer. Same idea as SceneHtml (own React root, deferred unmount so React 19
 * does not log a nested-root warning) but placement, culling, level of detail and clustering belong to the layer.
 */
export function Marker({
  position,
  kind,
  children,
  id,
  alert = false,
  dot,
  label,
  group,
}: MarkerProps) {
  const anchor = useRef<Object3D>(null);
  const rootRef = useRef<Root | null>(null);
  const gl = useThree((s) => s.gl);
  const auto = useId();
  const key = id ?? auto;
  const entry = useMemo(() => makeEntry(key), [key]);
  entry.kind = kind;
  entry.alert = alert;
  entry.priority = PRIORITY[kind] + (alert ? ALERT_BOOST : 0);
  entry.dotColor = dot;
  entry.group = group;

  useEffect(() => {
    const parent = gl.domElement.parentElement;
    if (!parent) return;
    const layer = layerOf(parent);
    layer.appendChild(entry.host);
    leadersOf(layer).appendChild(entry.g);
    entry.obj = anchor.current;
    entries.add(entry);
    observe(entry);
    const root = createRoot(entry.body);
    rootRef.current = root;
    root.render(children);
    return () => {
      entries.delete(entry);
      unobserve(entry);
      rootRef.current = null;
      entry.host.remove();
      entry.g.remove();
      setTimeout(() => root.unmount(), 0);
    };
    // children are re-rendered by the effect below; the root itself only depends on the canvas and this entry
  }, [gl, entry]);

  useEffect(() => {
    rootRef.current?.render(children);
    entry.pip.style.setProperty('--dc', dot ?? 'var(--lg-8a98a3)');
    const text = label ?? 'Device';
    entry.pip.setAttribute('aria-label', `${text}. Show details`);
    entry.pip.title = text;
  });

  return <object3D ref={anchor} position={position} />;
}
