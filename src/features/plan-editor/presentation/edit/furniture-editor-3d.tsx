'use client';
import { useRef } from 'react';
import type { Group } from 'three';
import CameraPresets from './camera-presets';
import Controller from './controller';
import Ghost from './ghost';
import Gizmos from './gizmos';
import TiltArcs from './tilt-arcs';
import Highlights from './highlights';
import PaintPicker from './paint-picker';
import Proxies from './proxies';
import SelectionScreen from './selection-screen';
import ViewInset from './view-inset';
import { useStore } from '@/features/plans/application/plans.store';
import useForceCutaway from '@/features/plan-editor/application/use-force-cutaway';
import useFurnitureKeys from '@/features/plan-editor/application/use-furniture-keys';
import './edit.css';

/**
 * FURNITURE view, inside the Canvas: pick furniture by clicking it, drag it across the floor with the wall / solid-item collision of the plan editor,
 * rotate it with the ring or the keys, lift it with the arrow gizmo, place catalog items with a ghost that follows the cursor. Walls, rooms and openings are not pickable here.
 */
export default function FurnitureEditor3D() {
  const proxies = useRef<Group>(null);
  const painting = useStore((s) => s.tool === 'paint'); // the paint bucket replaces dragging: clicks paint instead of selecting and moving
  useForceCutaway();
  useFurnitureKeys();
  return (
    <>
      <Proxies group={proxies} all={false} />
      <Gizmos />
      <TiltArcs />
      <SelectionScreen />
      <Highlights furniture />
      <Ghost />
      <CameraPresets />
      <ViewInset />
      {painting ? <PaintPicker /> : <Controller mode="furniture" proxies={proxies} />}
    </>
  );
}
