'use client';
import type { PlanLayersProps } from './plan-layer-props.model';
import { BackdropLayers } from './plan-backdrop-layers';
import { StructureLayers } from './plan-structure-layers';
import { OverlayLayers } from './plan-overlay-layers';

/** Everything drawn inside the plan canvas, bottom to top: paper, ground, rooms, walls, openings, handles, dimensions, and the shape being drawn. */
export default function PlanLayers(p: PlanLayersProps) {
  return (
    <>
      <BackdropLayers {...p} />
      <StructureLayers {...p} />
      <OverlayLayers {...p} />
    </>
  );
}
