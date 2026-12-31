'use client';
import { useState } from 'react';
import { FLOORS, WALLS, paintLevelWalls } from '@/features/polyhaven/domain/materials.utils';
import { usePaint } from '@/features/plan-editor/application/paint.store';
import { activeLevelId } from '@/features/plans/domain/levels.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { FloorKind, WallStyle } from '@/features/plans/domain/plan.model';
import { useVp } from '@/core/hooks/use-vp';
import HudPanel from '@/core/components/ui/hud-panel';
import MonoLabel from '@/core/components/ui/mono-label';
import { ColourField, MaterialGrid } from './material-fields';
import { FloorPhotoMaker } from '@/features/floor-photo/presentation/floor-photo-lazy';
import { MaterialBrowse } from '@/features/polyhaven/presentation/polyhaven-lazy';
import { createPortal } from 'react-dom';
import './paint-panel.css';

type Mode = 'colour' | 'floor' | 'wall';
const MODES: { id: Mode; label: string }[] = [
  { id: 'colour', label: 'Colour only' },
  { id: 'floor', label: 'Floors' },
  { id: 'wall', label: 'Walls' },
];

/**
 * The paint bucket's panel (Plan and Furniture modes): choose a material and a colour once, then click walls, rooms or furniture.
 * Alt-click picks the material and colour up from what you click.
 */
export default function PaintPanel() {
  const brush = usePaint((s) => s.brush);
  const setBrush = usePaint((s) => s.setBrush);
  const remember = usePaint((s) => s.remember);
  const view = useStore((s) => s.view);
  const tap = useVp().coarse;
  const setTool = useStore((s) => s.setTool);
  const editPlan = useStore((s) => s.editPlan);
  const [last, setLast] = useState<{ floor: FloorKind; wall: WallStyle }>({
    floor: 'oak',
    wall: 'plaster',
  });
  const mode: Mode =
    brush.floorPhoto || brush.floorMaterial ? 'floor' : (brush.material?.kind ?? 'colour');
  const [photoOpen, setPhotoOpen] = useState(false);
  const [textureOpen, setTextureOpen] = useState(false);
  const mat = brush.material;

  const choose = (m: Mode) => {
    if (m === 'colour') setBrush({ material: null });
    else if (m === 'floor') setBrush({ material: { kind: 'floor', id: last.floor } });
    else setBrush({ material: { kind: 'wall', id: last.wall } });
  };
  const wallsBrush = mode !== 'floor'; // the whole-level buttons paint walls: a floor material has nothing to lay on them
  const level = () => activeLevelId(useStore.getState());
  const all = (which: 'outside' | 'inside') => {
    editPlan((p) => paintLevelWalls(p, level(), which, brush));
    remember(brush.color);
  };

  return (
    <HudPanel title="Paint" meta="B" onClose={() => setTool('select')} className="inspector paint">
      <p className="hint">
        {view === 'furniture'
          ? `${tap ? 'Tap' : 'Click'} furniture, a wall or a floor to paint it.`
          : `${tap ? 'Tap' : 'Click'} a wall to paint that side, or a room to paint its floor.`}
        {tap ? '' : ' Alt-click picks up what is there.'}
      </p>
      <div className="field" role="group" aria-label="What to paint">
        <MonoLabel>Material</MonoLabel>
        <div className="seg" role="group" aria-label="Material type">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={mode === m.id}
              onClick={() => choose(m.id)}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>
      {mat?.kind === 'floor' && (
        <MaterialGrid
          kind="floor"
          value={mat.id}
          tint={brush.color}
          onPick={(id) => {
            setLast((l) => ({ ...l, floor: id }));
            setBrush({ material: { kind: 'floor', id } });
          }}
        />
      )}
      {mat?.kind === 'wall' && (
        <MaterialGrid
          kind="wall"
          value={mat.id}
          tint={brush.color}
          onPick={(id) => {
            setLast((l) => ({ ...l, wall: id }));
            setBrush({ material: { kind: 'wall', id } });
          }}
        />
      )}
      {mode === 'floor' && (
        <div className="field" role="group" aria-label="Floor photo">
          <button type="button" className="btn" onClick={() => setPhotoOpen(true)}>
            Use a photo of my floor...
          </button>
          {brush.floorPhoto && (
            <small className="field-note">
              Painting with your floor photo. Click a room to lay it.
            </small>
          )}
          <button type="button" className="btn" onClick={() => setTextureOpen(true)}>
            Material from Poly Haven...
          </button>
          {brush.floorMaterial && (
            <small className="field-note">
              Painting with a Poly Haven texture. Click a room, or a garden area, to lay it.
            </small>
          )}
        </div>
      )}
      {!mat && !brush.floorPhoto && !brush.floorMaterial && (
        <div className="field" role="group" aria-label="Clicking a room paints">
          <small className="field-note">
            Keeps what a surface is made of and changes only its colour.
          </small>
          <MonoLabel>Clicking a room paints its</MonoLabel>
          <div className="seg" role="group" aria-label="Clicking a room paints">
            <button
              type="button"
              aria-pressed={!brush.roomWalls}
              onClick={() => setBrush({ roomWalls: false })}
            >
              Floor
            </button>
            <button
              type="button"
              aria-pressed={!!brush.roomWalls}
              onClick={() => setBrush({ roomWalls: true })}
            >
              Walls
            </button>
          </div>
        </div>
      )}
      <div className="field" role="group" aria-label="Colour">
        <MonoLabel>Colour</MonoLabel>
        <ColourField
          value={brush.color}
          onChange={(color) => setBrush({ color })}
          reset="Natural"
          natural={
            mat ? (mat.kind === 'floor' ? FLOORS[mat.id].color : WALLS[mat.id].color) : undefined
          }
        />
      </div>
      {wallsBrush && (
        <div className="field" role="group" aria-label="Whole house">
          <MonoLabel>Whole level</MonoLabel>
          <button type="button" className="btn" onClick={() => all('outside')}>
            Paint all outside walls
          </button>
          <button type="button" className="btn" onClick={() => all('inside')}>
            Paint all inside walls
          </button>
        </div>
      )}
      {mat?.kind === 'wall' && (
        <small className="field-note">
          {tap
            ? 'Tap a room to paint all the walls around it.'
            : 'Shift-click paints both sides of a wall. Click a room to paint all the walls around it.'}
        </small>
      )}
      {photoOpen &&
        createPortal(
          <FloorPhotoMaker
            onClose={() => setPhotoOpen(false)}
            onPhoto={(floorPhoto) =>
              setBrush({ material: null, color: floorPhoto.avg, floorPhoto })
            }
            onColour={(color) => setBrush({ material: { kind: 'floor', id: last.floor }, color })}
          />,
          document.body,
        )}
      {textureOpen && (
        <MaterialBrowse
          use="floor"
          onClose={() => setTextureOpen(false)}
          onUse={(floorMaterial) =>
            setBrush({ material: null, color: floorMaterial.avg, floorMaterial })
          }
        />
      )}
    </HudPanel>
  );
}
