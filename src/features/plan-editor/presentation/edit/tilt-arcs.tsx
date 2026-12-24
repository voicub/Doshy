'use client';
import { useMemo } from 'react';
import { DoubleSide, Matrix4, Quaternion, Vector3 } from 'three';
import { useThemeColors } from '@/core/hooks/use-theme-colors';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { useEditUi } from '@/features/plan-editor/application/edit.store';
import { useMultiSel } from '@/features/plan-editor/application/multi-select.store';
import { gizmoSizes } from '@/features/plan-editor/domain/gizmo-pick.utils';
import { isCoarse } from '@/features/plan-editor/domain/pointer-kind.utils';
import { boxOf } from '@/features/plan-editor/domain/selection-box.utils';
import {
  arcMiddle,
  ringFrame,
  TILT_ARC,
  tiltRingOf,
  type TiltAxis,
  type TiltRing,
} from '@/features/plan-editor/domain/tilt-gizmo.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { canTilt } from '@/features/plans/domain/item-tilt.utils';
import { useHandleZoom } from './gizmos';

const DEG = Math.PI / 180;
const HOT = '#d6f6ff'; // a handle under the pointer (the yaw ring's)
const LINE_PX = 2;
const KNOB_PX = 6;
const SEGMENTS = 48;

/**
 * The pitch (X) and roll (Z) handles of the selected piece: two upright half circles round its base centre, in the planes of its own axes (green: pitch, orange: roll, the theme's
 * ok and warn colours), drawn at a constant size on screen with the yaw ring's faint grab band. The pointer logic hit-tests them with the same sizes (`tiltArcAt`, tilt-gizmo.utils.ts).
 * Nothing is built while no piece that can tilt is selected, while several are, or while another handle is being dragged. A piece that cannot tilt (wall, ceiling, rack ...) has none.
 */
export default function TiltArcs() {
  const sel = useStore((s) => s.sel);
  const plan = useStore((s) => s.plan);
  const mode = useEditUi((s) => s.gesture?.mode);
  const hot = useEditUi((s) => s.hoverGizmo);
  const several = useMultiSel((s) => s.ids.length > 1);
  const zoom = useHandleZoom();
  const colors = useThemeColors();
  const coarse = isCoarse();
  const s = useMemo(() => gizmoSizes(zoom, coarse), [zoom, coarse]);
  const ring = useMemo(() => {
    if (several || sel?.type !== 'item') return null;
    const it = plan.items.find((i) => i.id === sel.id);
    const box =
      it && CATALOG[it.kind] && canTilt(CATALOG[it.kind], it) && !it.locked && boxOf(plan, sel);
    return it && box ? tiltRingOf(it, box.lv, s.ringGap) : null;
  }, [plan, sel, several, s.ringGap]);
  if (!ring || (mode && mode !== 'tilt')) return null;
  const line = s.px(coarse ? LINE_PX + 1 : LINE_PX);
  const knob = s.px(coarse ? KNOB_PX + 3 : KNOB_PX);
  return (
    <>
      {(['pitch', 'roll'] as const).map((axis) => (
        <Arc
          key={axis}
          axis={axis}
          ring={ring}
          color={hot === axis ? HOT : axis === 'pitch' ? colors.ok : colors.warn}
          lit={hot === axis}
          band={s.band}
          line={line * (hot === axis ? 1.6 : 1)}
          knob={knob * (hot === axis ? 1.3 : 1)}
          faint={coarse ? 0.14 : 0.07}
        />
      ))}
    </>
  );
}

function Arc({
  axis,
  ring,
  color,
  lit,
  band,
  line,
  knob,
  faint,
}: {
  axis: TiltAxis;
  ring: TiltRing;
  color: string;
  lit: boolean;
  band: number;
  line: number;
  knob: number;
  faint: number;
}) {
  const f = ringFrame(axis, ring.rot, ring.rx);
  const mid = arcMiddle(f);
  const q = new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(new Vector3(...f.u), new Vector3(...f.v), new Vector3(...f.n)),
  );
  const start = mid - TILT_ARC * DEG;
  const span = 2 * TILT_ARC * DEG;
  const r = ring.radius;
  return (
    <group position={[ring.x, ring.y, ring.z]} quaternion={q}>
      <mesh renderOrder={30}>
        <ringGeometry args={[r - band, r + band, SEGMENTS, 1, start, span]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={lit ? 0.2 : faint}
          depthTest={false}
          depthWrite={false}
          toneMapped={false}
          side={DoubleSide}
        />
      </mesh>
      <mesh renderOrder={31}>
        <ringGeometry args={[r - line, r + line, SEGMENTS, 1, start, span]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.9}
          depthTest={false}
          toneMapped={false}
          side={DoubleSide}
        />
      </mesh>
      <mesh position={[r * Math.cos(mid), r * Math.sin(mid), 0]} renderOrder={32}>
        <sphereGeometry args={[knob, 12, 8]} />
        <meshBasicMaterial color={color} depthTest={false} toneMapped={false} />
      </mesh>
    </group>
  );
}
