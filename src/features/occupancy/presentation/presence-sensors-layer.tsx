'use client';
import { MapPinLineIcon } from '@phosphor-icons/react';
import { useMemo } from 'react';
import { DoubleSide } from 'three';
import { useOccupancy } from '@/features/occupancy/application/use-occupancy';
import { isPresenceKind } from '@/features/occupancy/domain/occupancy-field.utils';
import { occupancyEntities } from '@/features/occupancy/domain/occupancy-entities.utils';
import { OCCUPIED_AT } from '@/features/occupancy/domain/occupancy.model';
import { useStore } from '@/features/plans/application/plans.store';
import { levelIdOf } from '@/features/plans/domain/levels.utils';
import { usePresence } from '@/features/presence/application/presence.store';
import { registerOverlayLayer } from '@/features/time-machine/application/overlay-layer.registry';
import type { OverlaySceneProps } from '@/features/time-machine/application/overlay-layer.registry';
import SensorField from './sensor-field';

const FLOOR_Y = 0.064; // above the floor slab, under the sensor fans
const WASH = '#5be08a';

/** Rooms that look occupied tinted by how sure we are, and the cone of every presence sensor of the level with the people its radar sees. No animation at any tier. */
function PresenceSensorsScene({ levelId, opacity }: OverlaySceneProps) {
  const plan = useStore((s) => s.plan);
  const house = useOccupancy();
  const sensors = useMemo(
    () => plan.items.filter((i) => isPresenceKind(i.kind) && levelIdOf(plan, i) === levelId),
    [plan, levelId],
  );
  const lit = house.rooms.flatMap((r) => {
    const room = plan.rooms.find((x) => x.id === r.roomId);
    return room &&
      !room.parent &&
      levelIdOf(plan, room) === levelId &&
      r.confidence >= OCCUPIED_AT / 2
      ? [{ room, c: r.confidence }]
      : [];
  });
  return (
    <group>
      {lit.map(({ room, c }) => (
        <mesh
          key={room.id}
          position={[room.x + room.w / 2, FLOOR_Y, room.y + room.h / 2]}
          rotation={[-Math.PI / 2, 0, 0]}
          renderOrder={1}
        >
          <planeGeometry args={[room.w, room.h]} />
          <meshBasicMaterial
            color={WASH}
            transparent
            opacity={opacity * c * 0.4}
            depthWrite={false}
            toneMapped={false}
            side={DoubleSide}
          />
        </mesh>
      ))}
      {sensors.map((it) => (
        <SensorField key={it.id} item={it} always />
      ))}
    </group>
  );
}

registerOverlayLayer({
  id: 'presence-sensors',
  label: 'Presence sensors',
  hint: 'Which rooms look occupied and what each sensor sees',
  icon: MapPinLineIcon,
  group: 'people',
  Scene: PresenceSensorsScene,
  useLegend: () => ({
    title: 'Presence',
    items: [
      { label: 'Room looks occupied (stronger = surer)', color: WASH },
      { label: 'What a sensor sees', color: '#73ffa6' },
    ],
    note: 'From the room sensors, with a fade after they go quiet. Open Who is where for the reasons.',
  }),
  useAvailable: () =>
    useStore(
      (s) =>
        s.plan.rooms.some((r) => r.presenceEntities?.length) ||
        s.plan.items.some((i) => isPresenceKind(i.kind)),
    ),
  // the people, their room sensors and the radars' coordinate sensors: the figures of a replayed moment need them
  replayEntities: (plan, states) => occupancyEntities(plan, states, usePresence.getState()),
});
