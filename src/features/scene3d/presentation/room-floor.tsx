'use client';
import { Marker } from './declutter-marker';
import { ListBulletsIcon } from '@phosphor-icons/react';
import { useRoomSheet } from '@/core/components/ui/room-sheet.store';
import { useEffect, useMemo, useRef, type MouseEvent } from 'react';
import { useFrame } from '@react-three/fiber';
import { SLOW_MOTION_MS, keepAlive } from '@/core/lib/frame-pacer.utils';
import type { MeshPhysicalMaterial } from 'three';
import { isOn } from '@/features/devices/domain/light.utils';
import { roomItems, roomLightEntities } from '@/features/plans/domain/rooms.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { useRoomFanIds } from '@/features/plans/application/use-room-fan';
import RoomFanButton from '@/features/plans/presentation/room-fan-button';
import { useLiveRoom } from '@/features/live/application/live.store';
import { useShallow } from 'zustand/react/shallow';
import { tiledTexture } from '@/features/garden/domain/textures.utils';
import { FLOORS, floorOf } from '@/features/polyhaven/domain/materials.utils';
import { useKnobs } from '@/core/lib/quality.store';
import { FLOOR_SURFACE } from '@/features/plans/domain/shell-look.utils';
import { levelIdOf } from '@/features/plans/domain/levels.utils';
import { activeVoids, holesIn } from '@/features/plans/domain/voids.utils';
import type { Room } from '@/features/plans/domain/plan.model';
import { useHoledSlab } from './use-holed-slab';
import { shellBox } from '@/features/scene3d/domain/shell-geometry.utils';
import { useMetricUv } from './use-metric-uv';
import { SHELL_COAT_ROUGH, surfaceProps } from '@/features/scene3d/domain/shell-materials.utils';
import { SPEC_GAIN } from '@/features/scene3d/domain/spec-env.utils';
import { turnUv } from '@/features/floor-photo/domain/floor-photo-uv.utils';
import { usePhotoUv } from '@/features/floor-photo/application/use-photo-uv';
import { useFloorPhoto } from '@/features/floor-photo/application/use-floor-photo';
import { lookKey, useMaterialLook } from '@/features/scene3d/application/use-material-look';
import { useWetSurface } from '@/features/weather/presentation/use-wet';
import { macroVariation } from '@/features/garden/domain/ground-macro.utils';
import { macroOf, roomGain, scaleColor } from '@/features/garden/domain/ground-look.utils';
import { useReducedMotion } from '@/core/hooks/use-reduced-motion';
import { withinTapSlop } from '@/core/utils/tap-slop.utils';

const FLOOR_T = 0.06;
/** A glazed or polished floor mirrors the sky a little brighter than the dim environment gives (spec-env.utils.ts; the chunk is patched by shell-materials.utils.ts). */
const COAT_DEFINES = { SPEC_ENV_GAIN: SPEC_GAIN.coat.toFixed(2) };

export default function RoomFloor({ room }: { room: Room }) {
  const kind = floorOf(room);
  const def = FLOORS[kind];
  const k = useKnobs();
  const materialLook = useMaterialLook(room.floorMaterial); // a Poly Haven texture (src/features/polyhaven/domain/material-ref.utils.ts): worn exactly like a floor photo, and wins over one
  const photoLook = useFloorPhoto(room.floorMaterial ? undefined : room.floorPhoto); // a photo of the real floor: the colour at Eco and Light, the picture at Balanced and above (src/features/floor-photo/domain/floor-photo.utils.ts)
  const photo = materialLook ?? photoLook; // whichever picture floor the room wears
  const surf = !photo && k.textures > 0 ? FLOOR_SURFACE[kind] : undefined; // kinds without a PBR look keep the voxel texture at every tier
  const hasPhoto = !!photo;
  const tex = useMemo(
    () => (surf || hasPhoto ? null : tiledTexture(kind, room.w, room.h, room.x, room.y)),
    [surf, hasPhoto, kind, room.w, room.h, room.x, room.y],
  );
  useEffect(() => () => tex?.dispose(), [tex]);
  const maps = useMemo(
    () =>
      photo
        ? (photo.props ?? { roughness: def.rough })
        : surf
          ? surfaceProps(surf, k, def.rough)
          : null,
    [photo, surf, k, def.rough],
  );
  const macro = useMemo(() => {
    const m = surf && macroOf(kind); // world-space tone patches break the repeat of an outdoor surface's tile
    return m ? macroVariation(m.tone, m.hue) : null;
  }, [surf, kind]);
  const plan = useStore((s) => s.plan);
  // stairwells of this level cut real holes in the floor (the lowest level lies on the ground and has none)
  const holes = useMemo(
    () => holesIn(room, activeVoids(plan, levelIdOf(plan, room))),
    [plan.voids, plan.levels, room.x, room.y, room.w, room.h, room.level],
  ); // keyed by the room rect values, so dragging another room does not rebuild
  const hole = useHoledSlab(room, holes, FLOOR_T);
  // metric uvs in world metres: the planks and tiles keep their size and run on through the next room
  const photoTile = photo?.props ? photo.tile : undefined; // the picture is on the floor: its metres per repeat; otherwise the colour alone needs no uvs
  const photoTurn = photo?.rotation ?? 0;
  const tile = photoTile ?? surf?.tile;
  const slab = useMemo(() => {
    if (!tile || hole) return null;
    const g = shellBox(
      room.w,
      FLOOR_T,
      room.h,
      k.bevelSegments,
      0.008,
      [room.x + room.w / 2, FLOOR_T / 2, room.y + room.h / 2],
      () => ({ tile }),
    );
    if (photoTile) turnUv(g, photoTurn);
    return g;
  }, [tile, photoTile, photoTurn, hole, room.w, room.h, room.x, room.y, k.bevelSegments]);
  useEffect(() => () => slab?.dispose(), [slab]);
  useMetricUv(hole, photoTile ? undefined : surf?.tile);
  usePhotoUv(hole, photoTile, photoTurn);
  const toggleMany = useStore((s) => s.toggleMany);
  const setFocusRoom = useStore((s) => s.setFocusRoom);
  const isLive = useStore((s) => s.view === 'live'); // the room chip toggles lights: editing views must never do that

  const lights = useStore(useShallow((s) => roomLightEntities(plan, room, s.states))); // names tell a fan switch from a light, so the states are read; the list only changes when the lights do
  const fanCount = useRoomFanIds(room).length; // a room with a fan has a device list even when no piece is linked
  const linked = useMemo(
    () => fanCount > 0 || roomItems(plan, room).some((i) => i.entity || i.rack?.light?.entity),
    [plan, room, fanCount],
  ); // the devices button only where something is linked
  // This room's own entities, not the whole map: a poll that changes other rooms' lights or any other reading does not render this room (and its label) again
  const lit = useStore(useShallow((s) => lights.filter((id) => isOn(s.states[id]))));
  const tempState = useStore((s) => (room.tempEntity ? s.states[room.tempEntity] : undefined));
  const live = useLiveRoom(room.id);
  const temp =
    live?.temp ??
    (tempState && {
      value: tempState.state,
      unit: tempState.attributes.unit_of_measurement ?? '',
    });
  const outdoor = def.outdoor;
  const mat = useRef<MeshPhysicalMaterial>(null);
  const coat = k.pbr === 'full' && !photo ? def.coat : 0; // glazed tile, marble, lacquered boards: a thin glossy layer, only where the tier draws layers (a photographed floor brings its own shine)
  const tint = photo
    ? photo.props
      ? '#ffffff'
      : photo.color
    : surf
      ? scaleColor(room.color ?? '#ffffff', roomGain(kind))
      : room.color; // a photo floor is tinted by nothing; a kind that used to wear the voxel texture keeps its brightness
  useWetSurface(
    mat,
    tint ?? '#ffffff',
    maps?.roughness ?? def.rough,
    Math.min(0.3, def.rough),
    0.3,
    outdoor,
  );
  // pool water drifts slowly (a still surface when the user prefers reduced motion)
  const still = useReducedMotion();
  useFrame(({ clock }) => {
    if (kind !== 'water' || photo || still || !k.ambient) return; // a photo's textures are shared: never drift them
    const t = clock.elapsedTime;
    const [x, y] = [t * 0.012, Math.sin(t * 0.35) * 0.03];
    tex?.offset.set(room.x / def.tileM + x, room.y / def.tileM + y);
    for (const m of maps ? [maps.map, maps.roughnessMap, maps.normalMap] : []) m?.offset.set(x, y); // the textures of a surface kind are shared: every pool drifts together
    keepAlive(false, SLOW_MOTION_MS);
  });

  // Tap the chip: if anything is lit turn it all off, otherwise turn it all on.
  const down = useRef<{ x: number; y: number; type: string } | null>(null);
  const toggleRoom = (e: MouseEvent<HTMLButtonElement>) => {
    const d = down.current;
    down.current = null;
    if (d && !withinTapSlop(e.clientX - d.x, e.clientY - d.y, d.type)) return; // pressed, dragged, released on the chip: not a tap
    const { states } = useStore.getState();
    void toggleMany(lit.length > 0 ? lit : lights.filter((id) => !isOn(states[id])));
  };

  return (
    <group>
      <mesh
        position={hole ? [0, 0, 0] : [room.x + room.w / 2, FLOOR_T / 2, room.y + room.h / 2]}
        receiveShadow
        onDoubleClick={(e) => {
          e.stopPropagation();
          setFocusRoom(room.id);
        }}
      >
        {hole ? (
          <primitive object={hole} attach="geometry" />
        ) : slab ? (
          <primitive object={slab} attach="geometry" />
        ) : (
          <boxGeometry args={[room.w, FLOOR_T, room.h]} />
        )}
        {coat > 0 ? (
          <meshPhysicalMaterial
            key={`${maps ? 'pbr' : 'flat'}-${macro ? 'macro' : 'plain'}-${lookKey(photo)}-coat`}
            ref={mat}
            {...(maps ?? { map: tex, roughness: def.rough })}
            {...macro}
            color={tint}
            metalness={def.metal}
            clearcoat={coat}
            defines={COAT_DEFINES}
            clearcoatRoughness={SHELL_COAT_ROUGH}
          />
        ) : (
          <meshStandardMaterial
            key={`${maps ? 'pbr' : 'flat'}-${macro ? 'macro' : 'plain'}-${lookKey(photo)}`}
            ref={mat}
            {...(maps ?? { map: tex, roughness: def.rough })}
            {...macro}
            color={tint}
            metalness={def.metal}
          />
        )}
      </mesh>
      {!room.parent && isLive && (
        <Marker
          id={`${room.id}:chip`}
          kind="chip"
          group={room.id}
          position={[room.x + room.w / 2, outdoor ? 0.4 : 0.9, room.y + room.h / 2]}
          label={room.name}
        >
          <div className="chip-row">
            <button
              className={`chip ${lit.length ? 'lit' : ''}`}
              disabled={!lights.length}
              onPointerDown={(e) =>
                (down.current = { x: e.clientX, y: e.clientY, type: e.pointerType })
              }
              onClick={toggleRoom}
              title={
                lights.length
                  ? lit.length
                    ? 'Turn room lights off'
                    : 'Turn room lights on'
                  : room.name
              }
            >
              <span className="chip-dot" />
              {room.name}
              {live?.presence === true && <span className="chip-occ" title="Occupied" />}
              {temp && <span className="chip-val">{`${temp.value}${temp.unit}`}</span>}
              {live?.humidity && (
                <span className="chip-val">{`${Math.round(live.humidity.value)}%`}</span>
              )}
            </button>
            <RoomFanButton room={room} variant="chip" />
            {linked && (
              <button
                type="button"
                className="chip-dev"
                aria-label={`Devices in ${room.name}`}
                title="Every device in this room"
                onClick={() => useRoomSheet.getState().open(room.id)}
              >
                <ListBulletsIcon size={14} aria-hidden />
              </button>
            )}
          </div>
        </Marker>
      )}
    </group>
  );
}
