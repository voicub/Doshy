'use client';
import { useMemo } from 'react';
import { sortedLevels } from '@/features/plans/domain/levels.utils';
import {
  MAX_LEVEL_HEIGHT,
  MIN_LEVEL_HEIGHT,
  buildingExtent,
  entryOf,
  overlappingLevels,
} from '@/features/plan-editor/domain/plan-ops-levels.utils';
import { roofOf } from '@/features/plans/domain/roof.utils';
import { activeLevelId } from '@/features/plans/domain/levels.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { useVp } from '@/core/hooks/use-vp';
import type { BuildingType } from '@/features/plans/domain/plan.model';
import HudPanel from '@/core/components/ui/hud-panel';
import MonoLabel from '@/core/components/ui/mono-label';
import Segmented from '@/core/components/ui/segmented';
import { Group } from './inspector-shared';
import './building-panel.css';
import '@/core/components/ui/compact-panels.css';
import { EntranceAndRoof } from './building-entrance';
import { fmt, ApartmentLevel, LevelStack } from './building-level';

const TYPES: readonly BuildingType[] = ['apartment', 'house'];
/** Building type (apartment or house) and its levels. An apartment is one flat lifted above the ground; a house stacks any number of levels. */
export default function BuildingPanel({ onClose }: { onClose?: () => void }) {
  const plan = useStore((s) => s.plan);
  const active = useStore((s) => activeLevelId(s));
  const levels = useMemo(() => sortedLevels(plan), [plan]);
  const type = plan.building?.type ?? 'apartment';
  const entry = entryOf(plan.building);
  const roof = roofOf(plan);
  const current = levels.find((l) => l.id === active) ?? levels[0];
  const extent = buildingExtent(levels);
  const overlaps = overlappingLevels(levels);
  const compact = useVp().vp !== 'regular';
  const entranceAndRoof = <EntranceAndRoof entry={entry} roof={roof} />;

  return (
    <HudPanel
      title="Building"
      meta={`${levels.length} level${levels.length > 1 ? 's' : ''}`}
      onClose={onClose}
      className="drawer building-panel"
    >
      <Group label="Type">
        <Segmented
          label="Building type"
          value={type}
          options={TYPES}
          onChange={useStore.getState().setBuildingType}
        />
      </Group>

      {!compact && entranceAndRoof}

      {type === 'apartment' ? (
        <ApartmentLevel current={current} levelCount={levels.length} />
      ) : (
        <LevelStack levels={levels} active={active} current={current} compact={compact} />
      )}

      {overlaps.length > 0 && (
        <small className="field-note warn" role="status">
          Floors overlap: {overlaps.map(([a, b]) => `${a.name} and ${b.name}`).join(', ')}. Raise
          the upper floor or lower the storey height.
        </small>
      )}
      <div className="field">
        <MonoLabel>Total building height</MonoLabel>
        <span
          style={{
            fontFamily: 'var(--font-label)',
            fontSize: 'var(--fs-sm)',
            fontVariantNumeric: 'tabular-nums lining-nums',
          }}
        >
          {fmt(extent.height)} m
          {extent.bottom < 0 ? ` (${fmt(-extent.bottom)} m below ground)` : ''}
        </span>
      </div>
      <small className="field-note">
        Heights stay between {MIN_LEVEL_HEIGHT} and {MAX_LEVEL_HEIGHT} m. Deleting a level removes
        everything on it; Undo brings it back.
      </small>
      {compact && (
        <details className="bp-more">
          <summary>More: entrance and roof</summary>
          {entranceAndRoof}
        </details>
      )}
    </HudPanel>
  );
}
