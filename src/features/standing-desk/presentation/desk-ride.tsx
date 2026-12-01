'use client';
import { useFrame } from '@react-three/fiber';
import type { RefObject } from 'react';
import type { Group } from 'three';
import { deskLiveOf } from '@/features/standing-desk/application/desk-live.runtime';

/**
 * A piece standing on a height adjustable desk rides with it: its stored height is where the desk is stored at, and while the desk is drawn somewhere else (moving,
 * or showing a real desk's height) this lifts or lowers the piece's whole group by the difference. Renders nothing; transform only.
 */
export default function DeskRide({
  root,
  deskId,
  base,
}: {
  root: RefObject<Group | null>;
  deskId: string;
  /** The group's resting height (the drop of a piece standing outside a raised building). */
  base: number;
}) {
  useFrame(() => {
    const g = root.current;
    const l = deskLiveOf(deskId);
    if (g) g.position.y = base + (l ? (l.shown - l.committed) * l.scale : 0);
  });
  return null;
}
