'use client';
import { LockSimpleIcon, LockSimpleOpenIcon, TrashIcon } from '@phosphor-icons/react';
import { perchElev } from '@/features/plan-editor/domain/perch.utils';
import { canSeparate } from '@/features/plan-editor/domain/split-composite.utils';
import { useState } from 'react';
import { CATALOG, FINISHES, type Def } from '@/features/catalog/domain/catalog.utils';
import { WALL_H } from '@/features/plans/domain/geometry.utils';
import { levelIdOf, planOfLevel } from '@/features/plans/domain/levels.utils';
import { collisionWalls } from '@/features/plan-editor/domain/placement.utils';
import { typedItemPatch } from '@/features/plan-editor/domain/plan-ops-items.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';
import HudPanel from '@/core/components/ui/hud-panel';
import NumField from '@/core/components/ui/num-field';
import { Group } from './inspector-shared';
import CarPaint from '@/features/cars/presentation/car-paint';
import { CameraOptions } from './security-options';
import { isPresenceKind } from '@/features/occupancy/domain/occupancy-field.utils';
import SensorOptions from '@/features/occupancy/presentation/sensor-options';
import CritterOptions from './critter-options';
import DeskOptions from '@/features/standing-desk/presentation/desk-options';
import InfraInspector from '@/features/utilities-layers/presentation/infra-inspector';
import RailingStyle, { isRailing } from '@/features/garden/presentation/railing-style';
import { isCarKind } from '@/features/cars/domain/cars.utils';
import SwapPieceModel from '@/features/catalog/presentation/swap-piece-model';
import SplitPieceModel from '@/features/catalog/presentation/split-piece-model';
import LightModelSection from '@/features/catalog/presentation/light-model-section';
import { ColourField } from './material-fields';
import RotateGroup from './rotate-group';
import ModelColours from './model-colours';
import ModelSurface, { PieceSurface } from './model-surface';
import ModelTextures from './model-textures';
import RoomItems from './room-items';
import { toggleLock } from '@/features/plan-editor/application/item-ops.service';
import { useVp } from '@/core/hooks/use-vp';
import { closeInspector } from '@/features/plan-editor/application/close-inspector.utils';
import './lock.css';
import dynamic from 'next/dynamic';

// the rack and device sections load only for a rack or a piece of rack equipment
const RackInspector = dynamic(() => import('@/features/racks/presentation/rack-inspector'), {
  loading: () => null,
});

/** Common heights above the floor for things sitting on furniture or hung on a wall. */
const ELEV_PRESETS = [
  { v: 0, label: 'Floor' },
  { v: 0.75, label: 'Desk top' },
  { v: 0.9, label: 'Worktop' },
  { v: 1.85, label: 'Fridge top' },
];

/** Lock a rug or a fixed piece so clicks and drags go to what stands on it. */
function LockGroup({ item }: { item: Item }) {
  return (
    <Group label="Lock" className="ins-lock">
      <div className="lock-row">
        <p className="hint">
          {item.locked
            ? 'Locked: the mouse and the keys leave it alone. Pick it from the list below, or unlock it here.'
            : 'Lock a rug or a fixed piece so clicks and drags go to what stands on it.'}
        </p>
        <button
          type="button"
          className="btn"
          aria-pressed={!!item.locked}
          onClick={() => toggleLock(item.id)}
        >
          {item.locked ? (
            <LockSimpleIcon size={14} aria-hidden />
          ) : (
            <LockSimpleOpenIcon size={14} aria-hidden />
          )}
          {item.locked ? 'Unlock' : 'Lock'}
        </button>
      </div>
    </Group>
  );
}

type TypedProps = { item: Item; typed: (p: Partial<Item>) => void };

/** Where it stands and which way it faces; `notice` says when a typed spot was moved out of a wall. */
function PositionGroup({ item: it, typed, notice }: TypedProps & { notice: string | null }) {
  return (
    <Group label="Position" className="ins-pos">
      <div className="grid3">
        <NumField
          label="X"
          unit="m"
          value={it.x}
          step={0.01}
          live={false}
          onChange={(x) => typed({ x })}
        />
        <NumField
          label="Y"
          unit="m"
          value={it.y}
          step={0.01}
          live={false}
          onChange={(y) => typed({ y })}
        />
      </div>
      {notice && (
        <small className="field-note warn" role="status">
          {notice}
        </small>
      )}
    </Group>
  );
}

/** Width, depth and height, and what the stairs do to the floors around them. */
function SizeGroup({
  item: it,
  def,
  typed,
  set,
}: TypedProps & { def: Def; set: (p: Partial<Item>) => void }) {
  if (def.rack || it.mount) return <p className="hint ins-size">Size follows the rack kind.</p>;
  return (
    <>
      <Group label="Size" className="ins-size">
        <div className="grid3">
          <NumField
            label="Width"
            unit="m"
            value={it.w}
            min={0.05}
            live={false}
            onChange={(w) => typed({ w })}
          />
          <NumField
            label="Depth"
            unit="m"
            value={it.d}
            min={0.05}
            live={false}
            onChange={(d) => typed({ d })}
          />
          <NumField label="Height" unit="m" value={it.h} min={0.01} onChange={(h) => set({ h })} />
        </div>
      </Group>
      {def.stair && def.stair !== 'step' && (
        <p className="hint ins-size">
          {def.stair === 'up'
            ? 'The floor above gets its opening automatically and keeps up when you move or turn these stairs.'
            : 'Opens this floor for the way down, and follows these stairs.'}{' '}
          Height is the storey it spans.
        </p>
      )}
    </>
  );
}

/** How high above the floor it sits; a piece that perches can drop onto whatever is under it. */
function ElevationGroup({
  item,
  set,
  rest,
}: {
  item: Item;
  set: (p: Partial<Item>) => void;
  rest?: () => void;
}) {
  const elev = item.elev ?? 0;
  return (
    <Group label="Elevation" className="ins-elev">
      <NumField
        label="Height from floor"
        unit="m"
        value={elev}
        min={0}
        max={WALL_H}
        step={0.05}
        onChange={(v) => set({ elev: v || undefined })}
      />
      <div className="presets" role="group" aria-label="Elevation presets">
        {ELEV_PRESETS.map((p) => (
          <button
            key={p.v}
            type="button"
            className="preset"
            aria-pressed={Math.abs(elev - p.v) < 1e-6}
            onClick={() => set({ elev: p.v || undefined })}
          >
            {p.label} {p.v}
          </button>
        ))}
        {rest && (
          <button type="button" className="preset" onClick={rest}>
            Rest on what is under it
          </button>
        )}
      </div>
    </Group>
  );
}

/** A legacy composite (a unit with its sink, hob or cushions built in) can be taken apart into the empty piece and each part. */
function SeparateGroup({ id }: { id: string }) {
  const separate = useStore((s) => s.separateParts);
  return (
    <Group label="Parts" className="ins-parts">
      <p className="hint">
        This piece has other things built in. Separate them into the empty piece and one piece each,
        in the same places, so each can be moved, replaced or linked on its own. Undo brings it
        back.
      </p>
      <button type="button" className="btn" onClick={() => separate(id)}>
        Separate parts
      </button>
    </Group>
  );
}

/** What it looks like: paint (cars), critter options, railing style, or a plain finish. */
function LookGroup({
  item: it,
  def,
  set,
}: {
  item: Item;
  def: Def;
  set: (p: Partial<Item>) => void;
}) {
  return (
    <div className="ins-look">
      {isCarKind(it.kind) && <CarPaint item={it} set={set} />}
      {def.critter && <CritterOptions item={it} />}
      {isRailing(it.kind) && <RailingStyle item={it} />}
      {!isCarKind(it.kind) && !def.critter && (it.color || def.parts.some((p) => p.m)) && (
        <Group label="Finish">
          <ColourField
            undoable
            lead={FINISHES}
            value={it.color ?? null}
            reset="Original"
            onChange={(color) => set({ color: color ?? undefined })}
          />
        </Group>
      )}
      {!isCarKind(it.kind) && !def.critter && def.parts.some((p) => p.m) && (
        <PieceSurface item={it} />
      )}
    </div>
  );
}

/** A piece of furniture: where it stands, how big it is, how high it sits and what it looks like. Home Assistant links live in the Link mode. */
export default function FurnitureInspector({ id }: { id: string }) {
  const plan = useStore((s) => s.plan);
  const patch = useStore((s) => s.patch);
  const remove = useStore((s) => s.remove);
  const compact = useVp().vp !== 'regular';
  const [notice, setNotice] = useState<string | null>(null);
  const it = plan.items.find((i) => i.id === id);
  const def = it && CATALOG[it.kind];
  if (!it || !def) return null;

  const set = (p: Partial<Item>) => patch('item', it.id, p);
  /** Typed position, size or rotation: stopped by walls and solid items exactly like a drag. */
  const typed = (p: Partial<Item>) => {
    const { patch: out, moved } = typedItemPatch(
      collisionWalls(planOfLevel(plan, levelIdOf(plan, it)), it.id),
      it,
      def,
      p,
    );
    set(out);
    setNotice(
      moved
        ? `Moved to X ${out.x?.toFixed(2)} Y ${out.y?.toFixed(2)} m: that spot is inside a wall.`
        : null,
    );
  };
  const lock = <LockGroup item={it} />;
  const camera = /^sec_(cam|doorbell)/.test(it.kind) && <CameraOptions item={it} />;
  const presence = isPresenceKind(it.kind) && <SensorOptions item={it} />;

  return (
    <HudPanel title="Furniture" meta={def.brand} onClose={closeInspector} className="inspector">
      <h3 className="hud-name">{def.label}</h3>
      <PositionGroup item={it} typed={typed} notice={notice} />
      <RotateGroup item={it} def={def} typed={typed} set={set} />
      <SizeGroup item={it} def={def} typed={typed} set={set} />
      <ElevationGroup
        item={it}
        set={set}
        rest={
          def.perch
            ? () => set({ elev: perchElev(plan, levelIdOf(plan, it), it, it.id) || undefined })
            : undefined
        }
      />
      {def.lift && <DeskOptions item={it} def={def} />}
      <InfraInspector item={it} />
      {(def.rack || def.gear || it.mount) && <RackInspector item={it} />}
      {canSeparate(it.kind) && <SeparateGroup id={it.id} />}
      {!compact && lock}
      {!compact && camera}
      {!compact && presence}
      <LookGroup item={it} def={def} set={set} />
      <ModelColours item={it} />
      <ModelSurface item={it} />
      <ModelTextures item={it} />
      <LightModelSection item={it} />
      <SwapPieceModel item={it} />
      <SplitPieceModel item={it} />
      {compact ? (
        <details className="adv">
          <summary>Advanced</summary>
          <div className="adv-body">
            {lock}
            {camera}
            {presence}
            <RoomItems type="item" id={it.id} />
          </div>
        </details>
      ) : (
        <RoomItems type="item" id={it.id} />
      )}
      <button className="btn danger ins-del" onClick={() => remove('item', it.id)}>
        <TrashIcon size={14} /> Remove
      </button>
    </HudPanel>
  );
}
