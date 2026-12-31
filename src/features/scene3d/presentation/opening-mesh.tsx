'use client';
import { lazy, Suspense, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { MathUtils } from 'three';
import { WALL_CUT_H, openingSwing } from '@/features/plans/domain/geometry.utils';
import { isOpenState } from '@/features/devices/domain/ha-state.model';
import { styleOf } from '@/features/plans/domain/openings.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Opening } from '@/features/plans/domain/plan.model';
import DoorStyles from './door-styles';
import { keepAlive } from '@/core/lib/frame-pacer.utils';
import { BAR, type Ref } from './opening-parts';
import { hallwayOf } from '@/features/plans/domain/hallway.utils';
import { useLevel } from '@/features/scene3d/application/use-level';
import WindowStyles from './window-styles';
import {
  OpenAir,
  OpenGlow,
  OpenTag,
  PLAIN_WALL,
  SWING_RATE,
  isGlazed,
} from '@/features/scene3d/presentation/opening-cues';
import { Window } from '@/features/scene3d/presentation/opening-window';
import { Door } from '@/features/scene3d/presentation/opening-door';

const Shafts = lazy(() => import('@/features/daylight/presentation/shafts')); // sun shafts through the glass: not on Eco, downloaded with the first glazed opening that draws them

export default function OpeningMesh({
  opening,
  wallLen,
  cutaway,
  glow,
  inward,
  thickness,
  wallTint = PLAIN_WALL,
}: {
  opening: Opening;
  wallLen: number;
  cutaway: boolean;
  glow: Ref;
  inward: 1 | -1; // which side of the wall (local +z or -z) faces into a room
  thickness: number;
  wallTint?: string; // colour of the wall around it, for the infill beside arches and round windows
}) {
  const x = opening.t * wallLen - wallLen / 2;
  const isWindow = opening.type === 'window';
  // an explicit swing wins; otherwise doors follow the editor default (left) and windows open into the room
  const sw = openingSwing(opening, isWindow ? (inward === 1 ? 'right' : 'left') : 'left');
  const top = opening.sill + opening.height;
  const known = useStore((s) => !!(opening.entity && s.states[opening.entity]));
  const { id: levelId } = useLevel();
  const outside = useStore((s) => {
    // the flat's own front door, seen from the building hallway, wears its number plate and peephole
    const h = hallwayOf(s.plan);
    return h?.openingId === opening.id ? (h.facade === 1 ? -1 : 1) : undefined;
  });
  const open = useStore((s) => !!opening.entity && isOpenState(s.states[opening.entity]));
  const amount = useRef(open ? 1 : 0);
  useFrame((_, dt) => {
    const t = open ? 1 : 0;
    const a = amount.current;
    amount.current =
      Math.abs(a - t) < 0.001 ? t : MathUtils.damp(a, t, SWING_RATE, Math.min(dt, 0.1));
    if (amount.current !== t) keepAlive();
  });
  const visTop = cutaway ? Math.min(top, WALL_CUT_H) : top;
  const hiddenInCut = cutaway && opening.sill >= WALL_CUT_H;
  const tagY = hiddenInCut ? opening.sill + opening.height / 2 : visTop + 0.32;
  const style = styleOf(opening);
  const styleProps = {
    o: opening,
    cutaway,
    glow,
    thick: thickness,
    amount,
    known,
    sw,
    inward,
    wallTint,
  };
  return (
    <group position={[x, 0, 0]}>
      {isWindow ? (
        style === 'casement' || style === 'twin' ? (
          <Window
            o={opening}
            cutaway={cutaway}
            glow={glow}
            thick={thickness}
            amount={amount}
            known={known}
            sw={sw}
          />
        ) : (
          <WindowStyles {...styleProps} />
        )
      ) : style === 'single' ? (
        <Door
          o={opening}
          cutaway={cutaway}
          thick={thickness}
          amount={amount}
          known={known}
          sw={sw}
          outside={outside}
        />
      ) : (
        <DoorStyles {...styleProps} />
      )}
      {isGlazed(opening) && (
        <group scale={[1, 1, inward]}>
          <Suspense fallback={null}>
            <Shafts
              w={opening.width - BAR * 2}
              sill={isWindow ? opening.sill : opening.sill + 0.05}
              top={top}
              glow={glow}
              cutaway={cutaway}
              level={levelId}
            />
          </Suspense>
        </group>
      )}
      {opening.entity && known && (
        <>
          {!hiddenInCut && (
            <OpenGlow
              w={opening.width}
              y0={opening.sill}
              y1={visTop}
              depth={thickness}
              amount={amount}
              sill={opening.sill}
            />
          )}
          <OpenAir o={opening} amount={amount} inward={inward} cut={cutaway} />
          <OpenTag open={open} position={[0, tagY, 0]} />
        </>
      )}
    </group>
  );
}
