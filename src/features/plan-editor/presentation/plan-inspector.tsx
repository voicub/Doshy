'use client';
import { PersonSimpleWalkIcon, TrashIcon, WallIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { WALL_T, wallLen } from '@/features/plans/domain/geometry.utils';
import { isFence } from '@/features/garden/domain/fences.utils';
import { GATE_KINDS, gateFor, type GateKind } from '@/features/garden/domain/gates.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { useShallow } from 'zustand/react/shallow';
import { walkHere } from '@/features/walkthrough/application/walk.store';
import HudPanel from '@/core/components/ui/hud-panel';
import MonoLabel from '@/core/components/ui/mono-label';
import VoidPanel from './void-panel';
import NumField from '@/core/components/ui/num-field';
import { Group, LevelTag } from './inspector-shared';
import { closeInspector } from '@/features/plan-editor/application/close-inspector.utils';
import { RoomLook, WallLook } from './surface-look';
import { OpeningPanel } from './opening-fields';

function WallPanel({ id }: { id: string }) {
  const plan = useStore((s) => s.plan);
  const remove = useStore((s) => s.remove);
  const resizeWallTo = useStore((s) => s.resizeWallTo);
  const w = plan.walls.find((x) => x.id === id);
  if (!w) return null;
  const len = wallLen(w);
  // one undo step: addOpening commits once; the new opening is the last one in the plan
  const addGate = (kind: GateKind) => {
    const gate = gateFor(w, plan.openings, kind);
    if (!gate) return;
    useStore.getState().addOpening(gate);
    const made = useStore.getState().plan.openings.at(-1);
    if (made) useStore.getState().select({ type: 'opening', id: made.id });
  };
  return (
    <HudPanel
      title="Wall"
      meta={
        <>
          <LevelTag plan={plan} entity={w} />
          {`${len.toFixed(2)} m`}
        </>
      }
      onClose={closeInspector}
      className="inspector"
    >
      <div className="field">
        <NumField
          label="Length"
          unit="m"
          value={len}
          step={0.05}
          min={0.1}
          live={false}
          onChange={(v) => resizeWallTo(w.id, v)}
        />
        <small className="field-note">
          Moves the far end along the wall. Thickness is fixed at{' '}
          {Math.round((w.thickness ?? WALL_T) * 100)} cm.
        </small>
      </div>
      <WallLook wall={w} />
      {isFence(w.style) && (
        <Group label="Gate">
          {(Object.keys(GATE_KINDS) as GateKind[]).map((k) => {
            const room = gateFor(w, plan.openings, k) !== null;
            return (
              <button
                key={k}
                type="button"
                className="btn"
                disabled={!room}
                title={
                  room ? undefined : 'There is no free stretch of this fence wide enough for it.'
                }
                onClick={() => addGate(k)}
              >
                {GATE_KINDS[k].label}
              </button>
            );
          })}
          <small className="field-note">
            Cuts a swinging gate into the middle of the fence. You can move it and change its size
            afterwards.
          </small>
        </Group>
      )}
      <p className="hint">Drag to move; delete and redraw to resize.</p>
      <button className="btn danger" onClick={() => remove('wall', w.id)}>
        <TrashIcon size={14} /> Delete
      </button>
    </HudPanel>
  );
}

function RoomPanel({ id }: { id: string }) {
  const plan = useStore((s) => s.plan);
  const { patch, remove, moveRoom, resizeRoomTo, createRoomWalls } = useStore(
    useShallow((s) => ({
      patch: s.patch,
      remove: s.remove,
      moveRoom: s.moveRoom,
      resizeRoomTo: s.resizeRoomTo,
      createRoomWalls: s.createRoomWalls,
    })),
  );
  const [wallsMade, setWallsMade] = useState<number | null>(null);
  const r = plan.rooms.find((x) => x.id === id);
  if (!r) return null;

  const set = (p: Partial<typeof r>) => patch('room', r.id, p);
  const parents = plan.rooms.filter((o) => o.id !== r.id && !o.parent);
  const addWalls = () => {
    const before = plan.walls.length;
    createRoomWalls(r.id);
    setWallsMade(useStore.getState().plan.walls.length - before);
  };

  return (
    <HudPanel
      title="Room"
      meta={
        <>
          <LevelTag plan={plan} entity={r} />
          {`${(r.w * r.h).toFixed(1)} m2`}
        </>
      }
      onClose={closeInspector}
      className="inspector"
    >
      <label className="field">
        <MonoLabel>Name</MonoLabel>
        <input value={r.name} onChange={(e) => set({ name: e.target.value })} />
      </label>
      <div className="ins-look">
        <RoomLook room={r} />
      </div>
      <Group label="Inside size" className="ins-pos">
        <div className="grid3">
          <NumField
            label="Width"
            unit="m"
            value={r.w}
            step={0.05}
            min={0.5}
            live={false}
            onChange={(w) => resizeRoomTo(r.id, w, r.h)}
          />
          <NumField
            label="Depth"
            unit="m"
            value={r.h}
            step={0.05}
            min={0.5}
            live={false}
            onChange={(h) => resizeRoomTo(r.id, r.w, h)}
          />
        </div>
        <small className="field-note">Moves the east and south walls.</small>
      </Group>
      <Group label="Position" className="ins-pos">
        <div className="grid3">
          <NumField
            label="X"
            unit="m"
            value={r.x}
            step={0.05}
            live={false}
            onChange={(x) => moveRoom(r.id, x - r.x, 0)}
          />
          <NumField
            label="Y"
            unit="m"
            value={r.y}
            step={0.05}
            live={false}
            onChange={(y) => moveRoom(r.id, 0, y - r.y)}
          />
        </div>
        <small className="field-note">Walls, doors and furniture move with the room.</small>
      </Group>
      <label className="field ins-size">
        <MonoLabel>Part of room</MonoLabel>
        <select
          value={r.parent ?? ''}
          onChange={(e) => set({ parent: e.target.value || undefined })}
        >
          <option value="">None (own room)</option>
          {parents.map((o) => (
            <option key={o.id} value={o.id}>
              Alcove of {o.name}
            </option>
          ))}
        </select>
      </label>
      <button className="btn ins-size" onClick={addWalls}>
        <WallIcon size={14} /> Create walls around this room
      </button>
      <button
        className="btn ins-size"
        onClick={() => walkHere(r.id)}
        title="Switch to the live view and walk through this room in first person"
      >
        <PersonSimpleWalkIcon size={14} /> Walk here
      </button>
      {wallsMade !== null && (
        <small className="field-note ins-size" role="status">
          {wallsMade
            ? `Added ${wallsMade} wall${wallsMade > 1 ? 's' : ''}.`
            : 'Every edge already has a wall.'}
        </small>
      )}
      <button className="btn danger ins-del" onClick={() => remove('room', r.id)}>
        <TrashIcon size={14} /> Delete
      </button>
    </HudPanel>
  );
}

/** Walls, rooms, doors and windows: geometry and looks only. Entities and sensors live in the Home Assistant mode. */
export default function PlanInspector({
  type,
  id,
}: {
  type: 'wall' | 'room' | 'opening' | 'void';
  id: string;
}) {
  if (type === 'wall') return <WallPanel id={id} />;
  if (type === 'void') return <VoidPanel id={id} />;
  if (type === 'room') return <RoomPanel id={id} />;
  return <OpeningPanel id={id} />;
}
