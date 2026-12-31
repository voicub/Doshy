import type { Icon } from '@phosphor-icons/react';
import { useFrame } from '@react-three/fiber';
import { lazy, Suspense, useMemo, useRef } from 'react';
import { AdditiveBlending, Plane, Vector3, type SpriteMaterial } from 'three';
import { roomAtLevel } from '@/features/plans/domain/geometry.utils';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { elevationOf, floorY } from '@/features/plans/domain/levels.utils';
import { rgbCss, type RGB } from '@/features/devices/domain/light.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { glowTexture } from '@/features/garden/domain/textures.utils';
import type { Item } from '@/features/plans/domain/plan.model';
import type { MdiIcon } from '@/features/mdi-icons/domain/mdi.utils';
import MdiGlyph from '@/features/mdi-icons/presentation/mdi-glyph';
import { openZone } from '@/features/map/domain/zones.utils';
import { Marker as DeviceMarker } from '@/features/scene3d/presentation/declutter-marker';
import { openDevice, type DeviceGesture } from './item-gesture.utils';
import { useLevel } from '@/features/scene3d/application/use-level';
import { SHADOW_MAP } from '@/features/scene3d/domain/point-shadow.utils';
import { useReducedMotion } from '@/core/hooks/use-reduced-motion';
import Stream, { type StreamDrive, type StreamShape } from '@/features/ambient/presentation/stream';
import type { ItemFrame } from '@/features/devices/domain/item-frame.model';

/** A device reporting one of these is an alert: never folded into a cluster, always on top. */
const ERROR_STATES = ['error', 'fault', 'problem', 'tamper'];

/** Warm halo and rising heat shimmer for a heating radiator / climate item. `heat` is a 0..1 damped ref. */
export function HeatFx({
  item,
  elev,
  heat,
}: {
  item: Item;
  elev: number;
  heat: { current: number };
}) {
  const reduced = useReducedMotion();
  const halo = useRef<SpriteMaterial>(null);
  const shape = useMemo<StreamShape>(
    () => ({
      origin: [0, elev + item.h, 0],
      ext: [Math.max(0.05, item.w * 0.9), 0, Math.max(0.05, item.d)],
      dir: [0, Math.min(0.9, 0.35 + item.h * 0.6), 0],
      sway: 0.07,
      px: 3.2,
    }),
    [elev, item.h, item.w, item.d],
  );
  const drive = useMemo<StreamDrive>(
    () => (u) => {
      u.uLevel.value = heat.current * 0.4;
      u.uColor.value.set(1, 0.62, 0.3);
      return 0.35;
    },
    [heat],
  );
  useFrame(() => {
    if (halo.current) halo.current.opacity = heat.current * 0.5;
  });
  return (
    <>
      <sprite
        position={[0, elev + item.h * 0.55, 0.05]}
        scale={[item.w * 2 + 0.35, item.h * 1.6 + 0.35, 1]}
        renderOrder={3}
      >
        <spriteMaterial
          ref={halo}
          map={glowTexture()}
          color="#ff7a2a"
          transparent
          opacity={0}
          depthWrite={false}
          blending={AdditiveBlending}
          toneMapped={false}
        />
      </sprite>
      {!reduced && <Stream count={24} shape={shape} drive={drive} />}
    </>
  );
}

/** Where an item stands and the floor space its light pool is clipped to: the pool stays inside the space it belongs to (it would otherwise spill through walls onto the ground). Rooms with no wall between them (hall, living room, kitchen) are one space. */
export function useFloorPool(item: Item) {
  const { id: levelId } = useLevel();
  // an item standing outside a raised building is on the ground: the level group sits at the floor, so drop by the difference
  const drop = useStore((s) => floorY(s.plan, item) - elevationOf(s.plan, levelId));
  const room = useStore((s) => roomAtLevel(s.plan, levelId, item.x, item.y));
  const rooms = useStore((s) => s.plan.rooms);
  const walls = useStore((s) => s.plan.walls);
  const clips = useMemo(() => {
    if (!room) return [undefined];
    const zone = openZone({ ...useStore.getState().plan, rooms, walls }, levelId, room);
    return zone.map((r) => [
      new Plane(new Vector3(1, 0, 0), -r.x),
      new Plane(new Vector3(-1, 0, 0), r.x + r.w),
      new Plane(new Vector3(0, 0, 1), -r.y),
      new Plane(new Vector3(0, 0, -1), r.y + r.h),
    ]);
  }, [room, rooms, walls, levelId]);
  return { drop, clips };
}

type LampProps = {
  frame: ItemFrame;
  clips: (Plane[] | undefined)[];
  litPoint: boolean;
  castsPoint: boolean;
  lightY: number;
  /** Where the emitter sits sideways (m from the item's centre) and how far under `lightY` (a model light's emitter is exactly where the owner put it). */
  x?: number;
  z?: number;
  drop?: number;
  /** The first lamps in line also put light in the air: a cone under a ceiling fixture and a halo (`span` the item's larger footprint side, `k` its intensity share). Absent: none. */
  volume?: { span: number; k: number };
};

const LampVolume = lazy(() => import('./lamp-volume')); // downloaded with the first lit lamp that asks for it (volumetric light is off on Eco)

/** A light fixture's point light (the first few lamps only) and its soft pool on the floor, one per open space it reaches. */
export function LampLight({
  frame,
  clips,
  litPoint,
  castsPoint,
  lightY,
  x = 0,
  z = 0,
  drop = 0.15,
  volume,
}: LampProps) {
  const ceiling = lightY > 1.8;
  const poolSize = ceiling ? 5.2 : 3.4;
  return (
    <>
      {litPoint && (
        <pointLight
          ref={frame.lightRef}
          position={[x, lightY - drop, z]}
          intensity={0}
          distance={castsPoint ? (ceiling ? 9 : 6) : 3} // without a shadow map the light would pass through walls, so keep it short
          decay={1.6}
          castShadow={castsPoint}
          shadow-autoUpdate={false}
          shadow-mapSize={[SHADOW_MAP, SHADOW_MAP]}
          shadow-bias={-0.004}
          shadow-normalBias={0.03}
          shadow-camera-near={0.1}
          shadow-radius={3}
        />
      )}
      {clips.map((planes, i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.075, z]} renderOrder={2}>
          <planeGeometry args={[poolSize, poolSize]} />
          <meshBasicMaterial
            ref={(m) => void (frame.poolMats.current[i] = m)}
            map={glowTexture()}
            transparent
            opacity={0}
            depthWrite={false}
            blending={AdditiveBlending}
            toneMapped={false}
            clippingPlanes={planes}
          />
        </mesh>
      ))}
      {volume && (
        <Suspense fallback={null}>
          <LampVolume
            frame={frame}
            lightY={lightY}
            drop={drop}
            x={x}
            z={z}
            span={volume.span}
            k={volume.k}
          />
        </Suspense>
      )}
    </>
  );
}

type BadgeProps = {
  item: Item;
  st: HAState;
  label: string | undefined;
  /** Height of the marker above the item's floor. */
  y: number;
  canToggle: boolean;
  isCamera: boolean;
  lit: boolean;
  rgb: RGB;
  Icon: Icon;
  /** A Material Design drawing (the owner's pick, or Home Assistant's icon for the entity): drawn instead of `Icon` when there is one (src/features/mdi-icons/application/use-item-icon.ts). */
  mdi?: MdiIcon;
  gesture: DeviceGesture;
  /** Taps open the curtain card instead of toggling. */
  openCurtain: ((x: number, y: number) => void) | null;
  toggle: (entity: string) => unknown;
};

/** The state badge of a linked device in the live view: a toggle ring, a camera button or a plain value chip. */
export function ItemBadge({
  item,
  st,
  label,
  y,
  canToggle,
  isCamera,
  lit,
  rgb,
  Icon,
  mdi,
  gesture,
  openCurtain,
  toggle,
}: BadgeProps) {
  const alert = ERROR_STATES.includes(st.state);
  const on = lit || st.state === 'on';
  return (
    <DeviceMarker
      id={`${item.id}:ring`}
      kind={canToggle ? 'ring' : isCamera ? 'camera' : 'badge'}
      position={[0, y, 0]}
      alert={alert}
      dot={canToggle || isCamera || alert ? undefined : '#8a98a3'}
      label={`${label}: ${st.state}`}
    >
      {canToggle ? (
        <button
          className={`ring ${on ? 'on' : ''}`}
          style={{ ['--lc' as string]: rgbCss(rgb), ['--lc-soft' as string]: rgbCss(rgb, 0.45) }}
          title={`${label}: ${st.state}`}
          aria-label={`${label}: ${st.state}`}
          aria-pressed={on}
          onClick={(e) => {
            e.stopPropagation();
            if (gesture.tap(e.shiftKey, e.clientX, e.clientY))
              openCurtain ? openCurtain(e.clientX, e.clientY) : void toggle(st.entity_id);
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            gesture.menu(e.clientX, e.clientY);
          }}
          onPointerDown={(e) => gesture.start(e.clientX, e.clientY, e.pointerType)}
          onPointerUp={gesture.cancel}
          onPointerLeave={gesture.cancel}
        >
          {mdi ? (
            <MdiGlyph icon={mdi} size={16} />
          ) : (
            <Icon weight={lit ? 'fill' : 'regular'} size={16} />
          )}
        </button>
      ) : isCamera ? (
        <button
          type="button"
          className="badge"
          title={`${label}: ${st.state}. Open the picture`}
          onClick={(e) => openDevice(st.entity_id, e.clientX, e.clientY)}
        >
          {mdi ? <MdiGlyph icon={mdi} size={16} /> : <Icon size={16} />} {`${label} ${st.state}`}
        </button>
      ) : (
        <div className="badge">
          {mdi ? <MdiGlyph icon={mdi} size={16} /> : <Icon size={16} />}{' '}
          {`${st.state}${st.attributes.unit_of_measurement ?? ''}`}
        </div>
      )}
    </DeviceMarker>
  );
}
