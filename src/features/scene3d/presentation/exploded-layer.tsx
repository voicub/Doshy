'use client';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, type ReactNode } from 'react';
import type { Group } from 'three';
import { useExploded, useExplodedActive } from '@/core/lib/exploded.store';
import type { ExplodedMode } from '@/core/lib/exploded.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { levelsOf, sortedLevels } from '@/features/plans/domain/levels.utils';
import { roofOf } from '@/features/plans/domain/roof.utils';
import { explodedLive } from '@/features/scene3d/domain/exploded.runtime';
import {
  explodedTags,
  focusShows,
  layerLift,
  modeFor,
  type Layer,
  type LayerTag,
} from '@/features/scene3d/domain/exploded.utils';
import ExplodedTag from './exploded-tag';

/** Where a layer's label floats inside the layer, above the storey's floor (m). */
const TAG_Y: Record<Layer, number> = { floor: 0.15, furniture: 0.9, walls: 1.3, roof: 2.9 };

/**
 * One layer of a storey (its floor, its furniture, its walls, the roof): a group that rises by its share of the explosion and is hidden when another layer or storey has the focus.
 * Assembled, the group sits at 0 and costs a position write per drawn frame. Everything in it keeps its own coordinates: picking, shadows, batching and lights follow the matrices.
 * The layer's label floats with it (Layers mode only: Levels labels the storeys, see LevelTag).
 */
export default function ExplodedLayer({
  levelId,
  layer,
  children,
}: {
  levelId: string;
  layer: Layer;
  children: ReactNode;
}) {
  const count = useStore((s) => levelsOf(s.plan).length);
  const g = useRef<Group>(null);
  useFrame(() => {
    const grp = g.current;
    if (!grp) return;
    const mode = modeFor(explodedLive.mode, count);
    grp.position.y = explodedLive.k * layerLift(mode, layer);
    grp.visible = focusShows(mode, useExploded.getState().focus, levelId, layer);
  });
  return (
    <group ref={g}>
      {children}
      <LayerTag levelId={levelId} layer={layer} />
    </group>
  );
}

/** The labels of the view in its mode, or none while the house is assembled (or the other mode is showing). */
function useTags(want: ExplodedMode): LayerTag[] {
  const active = useExplodedActive();
  const mode = useExploded((s) => s.mode);
  const raw = useStore((s) => s.plan.levels);
  const building = useStore((s) => s.plan.building);
  return useMemo(() => {
    const levels = sortedLevels({ levels: raw });
    return active && modeFor(mode, levels.length) === want
      ? explodedTags(want, levels, !!roofOf({ building }))
      : [];
  }, [active, mode, raw, building, want]);
}

/** The label of a layer, mounted only while the view is lifted and in Layers mode. */
function LayerTag({ levelId, layer }: { levelId: string; layer: Layer }) {
  const tags = useTags('layers');
  const tag = tags.find((t) => t.level === levelId && t.layer === layer);
  return tag && <ExplodedTag label={tag.label} focusKey={tag.key} y={TAG_Y[layer]} />;
}

/** The label of a storey in Levels mode, at the storey's floor. */
export function LevelTag({ levelId }: { levelId: string }) {
  const tags = useTags('levels');
  const tag = tags.find((t) => t.level === levelId);
  return tag && <ExplodedTag label={tag.label} focusKey={tag.key} y={0.9} />;
}
