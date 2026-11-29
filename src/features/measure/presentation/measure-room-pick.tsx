'use client';
import { hostOf, roomParts } from '@/features/measure/domain/measure.utils';
import { roomAt } from '@/features/plans/domain/geometry.utils';
import type { LayerProps } from '@/features/plan-editor/domain/plan-layer.model';
import { useLayerPointer } from '@/features/plan-editor/application/use-layer-pointer';
import { Catcher } from '@/features/plan-editor/presentation/plan-tool-marks';
import { useMeasureUi } from '@/features/measure/application/measure-ui.store';
import { ACCENT } from '@/features/plan-editor/domain/plan-style.utils';

/** Tap a room to read its numbers (shown in the bar); its outline lights up, extensions included. */
export default function MeasureRoomPick({ plan, vb, px }: LayerProps) {
  const roomId = useMeasureUi((s) => s.roomId);
  const room = plan.rooms.find((r) => r.id === roomId);
  const handlers = useLayerPointer({
    defer: true,
    press: (pt) => {
      const hit = roomAt(plan, pt.x, pt.y);
      useMeasureUi.getState().set({ roomId: hit ? hostOf(plan, hit).id : null });
    },
  });
  return (
    <>
      {room && (
        <g
          pointerEvents="none"
          fill={ACCENT}
          fillOpacity={0.12}
          stroke={ACCENT}
          strokeWidth={2 * px}
        >
          {roomParts(plan, room).map((r, i) => (
            <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} />
          ))}
        </g>
      )}
      <Catcher vb={vb} handlers={handlers} />
    </>
  );
}
