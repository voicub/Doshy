'use client';
import { wallLen } from '@/features/plans/domain/geometry.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { OverallDimensions, RoomDimensions, WallDimensions, WallThickness } from './dimensions';
import { AxisGrid, OpeningTags } from './axis-tags';
import { WallEndHandles } from './editor-layers';
import { DragRoomOutline, RectDraft, WallDraft } from './draft-layers';
import { RoomChips } from './room-chips';
import { GroundDraft, GroundHandles } from '@/features/garden/presentation/ground-mark';
import LinesDraft from '@/features/garden/presentation/lines-draft';
import OpeningMark from './opening-mark';
import { Dim, SnapCursor } from './plan-bits';
import { PillarGhost } from './pillars';
import { PaintHover } from './paint2d';
import { presetOf, usePillarUi } from '@/features/plan-editor/application/pillar-ui.store';
import { openingAt } from '@/features/plan-editor/domain/plan-point.utils';
import { ROOM_DRAG } from '@/features/plan-editor/application/grabs.utils';
import { ACCENT, INK } from '@/features/plan-editor/domain/plan-style.utils';
import TraceLayer from '@/features/trace/presentation/trace-layer';
import FloorImportLayer from '@/features/floor-import/presentation/floor-import-layer';
import { PlanAnnotations } from './annotate-layer';
import WallLengthLabels from '@/features/measure/presentation/measure-labels';
import MeasureLayer from '@/features/measure/presentation/measure-layer';
import { PlanUtilities } from '@/features/utilities/presentation/utility-layer';
import InfraPlanLayer from '@/features/utilities-layers/presentation/infra-plan-layer';
import DevicePins from './device-pins';
import type { PlanLayersProps } from './plan-layer-props.model';

/** Garden handles, dimensions, the opening ghost, tool hovers, room chips, wall-end handles and every shape being drawn. */
export function OverlayLayers({
  plan,
  activeLevel,
  sel,
  tool,
  vb,
  u,
  px,
  dpx,
  touch,
  tiny,
  showDims,
  reach,
  free,
  g,
  pointer,
}: PlanLayersProps) {
  const openingDefaults = useStore((s) => s.openingDefaults);
  const pillarPreset = usePillarUi((s) => s.preset);
  const { cur, ptr, hover, panning, wallStart, roomStart, voidStart, drag, delta } = g;
  const selWall = sel?.type === 'wall' ? plan.walls.find((w) => w.id === sel.id) : undefined;
  const opGhost =
    hover && ptr && (tool === 'door' || tool === 'window')
      ? openingAt(tool, ptr, plan.walls, openingDefaults[tool], reach)
      : null;
  const opGhostWall = opGhost ? plan.walls.find((x) => x.id === opGhost.wallId) : undefined;
  const dragRoom = drag?.kind === 'room' ? plan.rooms.find((r) => r.id === drag.id) : undefined;
  const fingerWall = touch > 1 && tool === 'wall' && wallStart;
  const corner = voidStart ?? roomStart; // first corner of a rectangle, kept while it waits for the second tap
  return (
    <>
      <GroundHandles
        plan={plan}
        sel={sel}
        tool={tool}
        u={u}
        px={px}
        touch={touch}
        onGrab={pointer.grabGround}
      />
      {showDims && (
        <>
          <AxisGrid plan={plan} px={dpx} />
          <WallDimensions plan={plan} px={dpx} />
          <OverallDimensions plan={plan} px={dpx} />
          <RoomDimensions plan={plan} px={dpx} />
          <WallThickness plan={plan} px={dpx} />
          <OpeningTags plan={plan} px={dpx} />
        </>
      )}
      <WallLengthLabels plan={plan} px={dpx} />
      <DevicePins items={plan.items} px={px} />
      <PlanAnnotations
        plan={plan}
        activeLevel={activeLevel}
        tool={tool}
        vb={vb}
        u={u}
        px={px}
        dpx={dpx}
        touch={touch}
      />
      {opGhost && opGhostWall && (
        <OpeningMark
          o={opGhost}
          wall={opGhostWall}
          plan={plan}
          on
          ghost
          u={u}
          px={px}
          touch={touch}
        />
      )}
      {tool === 'paint' && hover && ptr && !panning && (
        <PaintHover plan={plan} at={ptr} px={px} both={ptr.shiftKey} />
      )}
      {tool === 'garden' && !panning && <GroundDraft cur={cur} hover={hover} u={u} />}
      {tool === 'lines' && !panning && (
        <LinesDraft cur={cur} hover={hover || touch > 1} u={u} px={px} />
      )}
      {tool === 'pillar' && hover && !panning && (
        <PillarGhost preset={presetOf(pillarPreset)} at={cur} u={u} px={px} />
      )}
      <RoomChips
        plan={plan}
        sel={sel}
        tool={tool}
        tiny={tiny}
        showDims={showDims}
        u={u}
        px={px}
        touch={touch}
        onGrab={(e, r) => pointer.startDrag(e, 'room', r.id, ROOM_DRAG)}
      />
      {selWall && tool === 'select' && (
        <WallEndHandles
          wall={selWall}
          px={px}
          touch={touch}
          onDown={(e, k) => pointer.startEnd(e, selWall, k)}
        />
      )}
      {selWall && (
        <Dim a={selWall.a} b={selWall.b} u={u} text={`${wallLen(selWall).toFixed(2)} m`} />
      )}
      {tool === 'wall' && wallStart && (
        <WallDraft start={wallStart} cur={cur} u={u} px={px} touch={touch} />
      )}
      {voidStart && <RectDraft start={voidStart} cur={cur} u={u} dashed />}
      {roomStart && <RectDraft start={roomStart} cur={cur} u={u} />}
      {corner && (
        <circle
          cx={corner.x}
          cy={corner.y}
          r={7 * px}
          fill={ACCENT}
          stroke={INK}
          strokeWidth={1.5 * px}
          pointerEvents="none"
        />
      )}
      {dragRoom && <DragRoomOutline plan={plan} room={dragRoom} px={px} />}
      <TraceLayer vb={vb} px={px} touch={touch} tool={tool} />
      <FloorImportLayer vb={vb} px={px} touch={touch} />
      {tool === 'ruler' && (
        <MeasureLayer
          plan={plan}
          activeLevel={activeLevel}
          vb={vb}
          u={u}
          px={px}
          dpx={dpx}
          touch={touch}
        />
      )}
      <PlanUtilities
        plan={plan}
        activeLevel={activeLevel}
        tool={tool}
        vb={vb}
        u={u}
        px={px}
        dpx={dpx}
        touch={touch}
      />
      <InfraPlanLayer
        plan={plan}
        activeLevel={activeLevel}
        tool={tool}
        vb={vb}
        u={u}
        px={px}
        dpx={dpx}
        touch={touch}
      />
      {/* snap cursor: crosshair + coordinate readout */}
      {(hover || fingerWall) &&
        tool !== 'ruler' &&
        tool !== 'annotate' &&
        tool !== 'pipes' &&
        tool !== 'circuits' &&
        tool !== 'wifi' && (
          <SnapCursor
            cur={cur}
            vb={vb}
            u={u}
            px={px}
            finger={touch > 1}
            free={free}
            delta={drag ? delta : null}
            wallLen={
              fingerWall && wallStart ? Math.hypot(cur.x - wallStart.x, cur.y - wallStart.y) : null
            }
          />
        )}
    </>
  );
}
