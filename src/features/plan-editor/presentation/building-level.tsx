'use client';
import { CopyIcon, TrashIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { DEFAULT_LEVEL_HEIGHT, RAISED_FLOOR } from '@/features/plans/domain/levels.utils';
import {
  MAX_LEVEL_HEIGHT,
  MIN_LEVEL_HEIGHT,
} from '@/features/plan-editor/domain/plan-ops-levels.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Level } from '@/features/plans/domain/plan.model';
import NumField from '@/core/components/ui/num-field';
import { Group } from './inspector-shared';
import './building-panel.css';

const ELEVATION_PRESETS = [
  { v: 0, label: 'Ground 0' },
  { v: RAISED_FLOOR, label: 'Raised 1.0' },
  { v: DEFAULT_LEVEL_HEIGHT, label: 'Storey 2.78' },
];
export const fmt = (n: number) => n.toFixed(2);

const updateLevel = (id: string, patch: Partial<Level>) =>
  useStore.getState().updateLevel(id, patch);

/** An apartment is one flat lifted above the ground: its height and storey. */
export function ApartmentLevel({ current, levelCount }: { current: Level; levelCount: number }) {
  return (
    <Group label={current.name}>
      <NumField
        label="Floor above ground"
        unit="m"
        value={current.elevation}
        step={0.05}
        onChange={(elevation) => updateLevel(current.id, { elevation })}
      />
      <div className="presets" role="group" aria-label="Floor height presets">
        {ELEVATION_PRESETS.map((p) => (
          <button
            key={p.v}
            type="button"
            className="preset"
            aria-pressed={Math.abs(current.elevation - p.v) < 1e-6}
            onClick={() => updateLevel(current.id, { elevation: p.v })}
          >
            {p.label}
          </button>
        ))}
      </div>
      <NumField
        label="Storey height"
        unit="m"
        value={current.height}
        step={0.05}
        min={MIN_LEVEL_HEIGHT}
        max={MAX_LEVEL_HEIGHT}
        live={false}
        onChange={(height) => updateLevel(current.id, { height })}
      />
      <p className="hint">
        {current.elevation <= 0.005
          ? 'Your flat stands on the ground: no steps are needed at the entrance.'
          : `Your flat is level 1 raised ${fmt(current.elevation)} m above the ground.`}
      </p>
      {levelCount > 1 && (
        <small className="field-note warn">
          This plan has {levelCount} levels. Switch to House to edit them all.
        </small>
      )}
    </Group>
  );
}

type RowProps = {
  level: Level;
  isActive: boolean;
  canDelete: boolean;
  compact: boolean;
  confirming: boolean;
  setConfirmId: (id: string | null) => void;
};

/** One level of a house: pick it, rename it, delete it (compact screens ask first), set its elevation and height. */
function LevelRow({ level: l, isActive, canDelete, compact, confirming, setConfirmId }: RowProps) {
  const { setActiveLevel, removeLevel } = useStore.getState();
  return (
    <div role="listitem" className={`level-row ${isActive ? 'active' : ''}`}>
      <div className="level-head">
        <button
          type="button"
          className="preset"
          aria-pressed={isActive}
          onClick={() => setActiveLevel(l.id)}
          aria-label={`Edit ${l.name}`}
        >
          {isActive ? 'Active' : 'Edit'}
        </button>
        <input
          aria-label={`Name of ${l.name}`}
          value={l.name}
          onChange={(e) => updateLevel(l.id, { name: e.target.value })}
        />
        <button
          type="button"
          className="icon-btn"
          aria-label={`Remove ${l.name}`}
          disabled={!canDelete}
          onClick={() => (compact ? setConfirmId(l.id) : removeLevel(l.id))}
        >
          <TrashIcon size={14} />
        </button>
      </div>
      {compact && confirming && (
        <div className="level-confirm" role="alert">
          <p className="hint">
            Remove {l.name} and everything on it (walls, rooms, furniture)? You can bring it back
            with Undo.
          </p>
          <div className="presets">
            <button type="button" className="btn" autoFocus onClick={() => setConfirmId(null)}>
              Keep it
            </button>
            <button
              type="button"
              className="btn danger"
              onClick={() => {
                removeLevel(l.id);
                setConfirmId(null);
              }}
            >
              Remove level
            </button>
          </div>
        </div>
      )}
      <div className="grid3">
        <NumField
          label="Elevation"
          unit="m"
          value={l.elevation}
          step={0.05}
          onChange={(elevation) => updateLevel(l.id, { elevation })}
        />
        <NumField
          label="Height"
          unit="m"
          value={l.height}
          step={0.05}
          min={MIN_LEVEL_HEIGHT}
          max={MAX_LEVEL_HEIGHT}
          live={false}
          onChange={(height) => updateLevel(l.id, { height })}
        />
      </div>
    </div>
  );
}

/** A house stacks any number of levels, top first. */
export function LevelStack({
  levels,
  active,
  current,
  compact,
}: {
  levels: Level[];
  active: string;
  current: Level;
  compact: boolean;
}) {
  const { addLevel } = useStore.getState();
  const [confirmId, setConfirmId] = useState<string | null>(null); // compact screens: the level waiting for "Remove level"
  const hasBasement = levels.some((l) => l.name === 'Basement');
  const moreLevels = (
    <>
      <button
        type="button"
        className="btn"
        onClick={() =>
          addLevel({ name: hasBasement ? undefined : 'Basement', elevation: -DEFAULT_LEVEL_HEIGHT })
        }
      >
        Add basement
      </button>
      <button
        type="button"
        className="btn"
        onClick={() => addLevel({ copyFrom: current.id, name: `${current.name} copy` })}
      >
        <CopyIcon size={14} /> Duplicate level
      </button>
    </>
  );
  return (
    <div className="stack" role="list" aria-label="Levels">
      {[...levels].reverse().map((l) => (
        <LevelRow
          key={l.id}
          level={l}
          isActive={l.id === active}
          canDelete={levels.length > 1}
          compact={compact}
          confirming={confirmId === l.id}
          setConfirmId={setConfirmId}
        />
      ))}
      <div className="presets">
        <button type="button" className="btn" onClick={() => addLevel()}>
          Add level above
        </button>
        {!compact && moreLevels}
      </div>
      {compact && (
        <details className="bp-more">
          <summary>More: basement, copy a level</summary>
          <div className="presets">{moreLevels}</div>
        </details>
      )}
    </div>
  );
}
