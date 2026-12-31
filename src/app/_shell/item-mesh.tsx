'use client';
import { SpeakerHighIcon } from '@phosphor-icons/react';
import { lazy, memo, Suspense, useMemo, useRef, type ReactNode, type RefObject } from 'react';
import { Color, type Group } from 'three';
import { CATALOG, type Def } from '@/features/catalog/domain/catalog.utils';
import { finishOf, carPresence } from '@/features/cars/domain/cars.utils';
import { critterPresence } from '@/features/ambient/domain/critters.utils';
import { iconOf, markerIconId, mdiOf } from '@/features/devices/domain/device-icons.utils';
import { useItemClass } from '@/features/devices/application/use-item-class';
import { WALL_CUT_H } from '@/features/plans/domain/geometry.utils';
import { TOGGLEABLE, domainOf } from '@/features/devices/domain/ha-state.model';
import { lightInfo } from '@/features/devices/domain/light.utils';
import { plateOf } from '@/features/cars/domain/plate.utils';
import { usePlateEdit } from '@/features/cars/application/plate-edit-state.store';
import { itemPlateFits } from '@/features/cars/domain/plate-fit.utils';
import { useKnobs } from '@/core/lib/quality.store';
import { volumeLamps } from '@/core/lib/volumetric.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';
import { isVacuumKind } from '@/features/ambient/domain/vacuum-grid.utils';
import { iconComponent } from '@/features/devices/presentation/device-icon-components.utils';
import { useItemIcon } from '@/features/mdi-icons/application/use-item-icon';
import { domainIcon } from '@/features/devices/domain/domain-icon.utils';
import DeviceGlyph from '@/features/devices/presentation/device-glyph';
import Barometer from '@/features/appliances/presentation/barometer';
import CameraFov from '@/features/scene3d/presentation/camera-fov';
import { isPresenceKind } from '@/features/occupancy/domain/occupancy-field.utils';
import SensorField from '@/features/occupancy/presentation/sensor-field';
import CarMesh from '@/features/cars/presentation/car-mesh';
import { Marker as DeviceMarker } from '@/features/scene3d/presentation/declutter-marker';
import Critter from '@/features/ambient/presentation/critter';
import {
  HeatFx,
  ItemBadge,
  LampLight,
  useFloorPool,
} from '@/features/devices/presentation/item-extras';
import PendantCord from '@/features/devices/presentation/pendant-cord';
import { useModelLight } from '@/features/devices/application/use-model-light';
import { hangsFromCeiling, isModelLight } from '@/features/catalog/domain/light-model-role.utils';
import { deviceDrive } from '@/features/devices/domain/item-drive.utils';
import { useDeviceGesture } from '@/features/devices/presentation/item-gesture.utils';
import { useItemMotion } from '@/features/devices/presentation/item-motion.utils';
import { ItemParts, usePartDraw } from '@/features/catalog/presentation/item-parts';
import { itemPointerProps } from '@/features/devices/presentation/item-pointer.utils';
import {
  useIsoItemGone,
  useIsoSink,
  useIsoZone,
} from '@/features/scene3d/application/iso-state.store';
import { useCutaway } from '@/features/scene3d/application/use-level';
import {
  useAutoCut,
  useSquash,
  useWallPieceGone,
} from '@/features/scene3d/application/facing-state.store';
import { useModelNode } from '@/features/scene3d/presentation/model-mesh';
import { ClothDriver } from '@/features/models/presentation/cloth-lazy';
import { clothOf, layerOfRole } from '@/features/models/domain/cloth.model';
import { nudgeCloth } from '@/features/models/domain/cloth.runtime';
import { useClothEnv } from '@/app/_shell/use-cloth-env';
import type { ThreeEvent } from '@react-three/fiber';
import { useReducedMotion } from '@/core/hooks/use-reduced-motion';
import { emitsLight, lampRank, pointShadowIds } from '@/features/scene3d/domain/point-shadow.utils';
import SceneHtml from '@/features/scene3d/presentation/scene-html';
import { useOutOfSeason } from '@/features/vegetation/presentation/seasonal-fx';
import SensorFx, { RunFx, SensorStub } from '@/features/devices/presentation/sensor-fx';
import { useItemFrame } from '@/features/devices/application/use-item-frame';
import { useItemLive } from '@/features/devices/application/use-item-live';
import type { ItemLive } from '@/features/devices/domain/item-live.model';
import { carriersOf } from '@/features/standing-desk/domain/desk-carry.utils';
import DeskRide from '@/features/standing-desk/presentation/desk-ride';
import DeskRig from '@/features/standing-desk/presentation/desk-rig';
import DeskTip, { deskPointer } from '@/features/standing-desk/presentation/desk-tip';
import Vacuum from '@/features/ambient/presentation/vacuum';
import { useRackClutter } from '@/features/racks/application/use-rack-clutter';
import { rackPointerProps } from '@/features/racks/presentation/rack-pointer.utils';
import WashFx from '@/features/appliances/presentation/wash-fx';
import { canTilt, hasTilt, tiltPose } from '@/features/plans/domain/item-tilt.utils';
import { canBatchItem } from '@/features/scene3d/domain/batch-eligible.utils';

const RackRig = lazy(() => import('@/features/racks/presentation/rack-rig')); // what is inside a rack (equipment, LEDs, doors): downloaded with the first rack

const DEG = Math.PI / 180;
const WALL_CAP = '#23262e'; // same dark top as the cut-away walls
const APPLIANCE_WHITE = '#dff0ff';
const NO_LIVE: ItemLive = {}; // a height adjustable desk is no sensor: a number or sensor linked to it is its height (src/features/standing-desk)

/** Whether this lamp gets a real point light (only the first few lamps do: every light costs every lit pixel), whether that light casts a shadow and whether the lamp puts light in the air (the first few lamps in line: a cone and a halo, one draw each). */
function useLampLight(
  item: Item,
  emits: boolean,
  pointLights: number,
  pointShadows: boolean,
  volumes: number,
) {
  const rank = useStore((s) => lampRank(s.plan.items, item.id, s.states));
  const litPoint = emits && rank < pointLights; // a real light only for the first few lamps (the rest still glow and paint a pool on the floor)
  const shadowed = useStore((s) => pointShadowIds(s.plan.items, s.states).has(item.id));
  return {
    litPoint,
    castsPoint: litPoint && pointShadows && shadowed,
    volume: emits && rank < volumes,
  };
}

/** A solid building part (column, riser) cut down like the walls in cut-away view: a dark cap on top. */
function CutCap({ item, def, y }: { item: Item; def: Def; y: number }) {
  const round = def.parts[0]?.shape === 'cyl';
  return (
    <mesh position={[0, y + WALL_CUT_H + 0.003, 0]} castShadow>
      {round ? (
        <cylinderGeometry args={[item.w / 2, item.w / 2, 0.006, 24]} />
      ) : (
        <boxGeometry args={[item.w, 0.006, item.d]} />
      )}
      <meshStandardMaterial color={WALL_CAP} roughness={0.7} />
    </mesh>
  );
}

function ItemInner({
  item,
  def,
  cut,
  rootRef,
}: {
  item: Item;
  def: Def;
  cut: boolean;
  rootRef?: RefObject<Group | null>;
}) {
  const st = useStore((s) => (item.entity ? s.states[item.entity] : undefined));
  const desk = !!def.lift; // a height adjustable desk
  const live = useItemLive(item); // a sensor reading, or the run state of an appliance on a smart plug (useItemLive.ts)
  const lv = desk ? NO_LIVE : live;
  const carrier = useStore((s) => carriersOf(s.plan).get(item.id)); // the desk this piece stands on: it goes up and down with it
  const mdi = useItemIcon(item); // a Material Design icon: the owner's pick, or Home Assistant's own for the entity (Display > Device icons)
  const edit = useStore((s) => s.view !== 'live'); // editing views never toggle devices and carry no state badges
  const toggle = useStore((s) => s.toggle);
  const knobs = useKnobs();
  const reduced = useReducedMotion();
  const domain = item.entity ? domainOf(item.entity) : undefined;
  const canToggle = !!domain && TOGGLEABLE.includes(domain) && !desk; // a click never toggles a desk linked to a cover: the cover would drive it all the way
  const echo = item.kind === 'echo_dot';
  const cls = useItemClass(item);
  const notLamp = !!def.light && (cls === 'fan' || cls === 'heater'); // a fan switch drawn as a ceiling light is no lamp: no pool, no point light, no glow
  const emits = !notLamp && emitsLight(item.entity, def, item.kind, st); // only real light fixtures cast a pool and a point light; other appliances just light their glow parts
  const { litPoint, castsPoint, volume } = useLampLight(
    item,
    emits,
    knobs.pointLights,
    knobs.pointShadows,
    volumeLamps(knobs.volumetric),
  );
  const elev = item.elev ?? 0;
  const isCamera = domain === 'camera' || /^sec_(cam|doorbell)/.test(item.kind);
  const presence =
    carPresence(item.kind, item.entity, st?.state) ??
    critterPresence(item.kind, item.entity, st?.state); // cars: headlights glow at home, ghost when away; animals with a pet tracker: ghost when away
  const away = presence === 'away';
  const info = lightInfo(st, def.light?.color ?? (emits ? '#ffd9a0' : APPLIANCE_WHITE));
  const drive = deviceDrive({ item, def, st, lv, presence, domain, echo });
  const lit = emits ? info.on : drive.level0 > 0;
  const tint = useMemo(() => new Color(lv.sensor?.color ?? '#ffffff'), [lv.sensor?.color]);
  const motion = useItemMotion(item, def, st);
  const gesture = useDeviceGesture(item.entity);
  const cloth = clothOf(def.cloth, item.params); // a curtain made from a model: it opens, gathers and sways (docs/curtains.md)
  const interactive = !!item.entity || motion.curtainCard || !!cloth; // only an item that does something on a tap carries handlers (below): it is a raycast target, so it is no batch member
  const batch = canBatchItem({ edit, interactive, desk, rides: !!carrier, rack: !!def.rack });
  const model = useModelNode(def, item.kind, item.tint, emits, item.skin, batch, item.surface);
  const draw = usePartDraw(def, item, knobs, away, motion.fx, !!model.node);
  const clothEnv = useClothEnv(item, !!cloth && !!model.copy);
  const frame = useItemFrame({
    item,
    def,
    edit,
    reduced,
    echo,
    thermo: drive.thermo,
    heating: drive.heating,
    media: drive.media,
    sec: drive.sec,
    state: st?.state,
    lv,
    tint,
    motion,
    targetLevel: notLamp ? 0 : emits ? info.level : drive.sec ? drive.sec.level : drive.level0,
    rgb: info.rgb,
  });
  const emitter = useModelLight(item, def, model.glow, frame); // a model light: its glowing materials join the frame, its emitter sits where the owner put it
  const { drop, clips } = useFloorPool(item);
  const plateEditing = usePlateEdit((s) => (s.editing?.id === item.id ? s.editing.end : null)); // the plate the inspector is adjusting on this car, outlined

  const lightY = ((def.light?.y ?? def.h * 0.8) * item.h) / def.h + elev;
  const cutK = cut && item.h > WALL_CUT_H ? WALL_CUT_H / item.h : 1; // solid building parts (columns, risers) are cut down like the walls in cut-away view
  const label = st?.attributes.friendly_name ?? item.entity;
  const plain = itemPointerProps({
    item,
    domain,
    lv,
    gesture,
    canToggle,
    curtainCard: motion.curtainCard,
    openCurtain: motion.openCurtain,
    toggle,
  });
  // Only an item that does something on a tap carries handlers: every handler makes the item a raycast target for each pointer move, and a lamp or a rug with no entity has nothing to answer.
  const tapped = cloth
    ? {
        ...plain,
        onPointerDown: (e: ThreeEvent<PointerEvent>) => {
          nudgeCloth(item.id, e.point); // a model curtain swings a little; the tap still does what it did
          plain.onPointerDown?.(e);
        },
      }
    : plain;
  const pointer = edit
    ? {}
    : def.rack
      ? rackPointerProps(item.id) // a tap opens the rack, then picks a piece in it (src/features/racks)
      : desk
        ? deskPointer(item.id, tapped)
        : interactive
          ? tapped
          : {}; // a desk: hover or a tap opens its Sit and Stand tip

  // the one place a piece is posed: yaw, then pitch and roll about its base centre, lifted so no corner sinks (src/features/plans/domain/item-tilt.utils.ts); everything below follows it (parts, lights, shadows, picking, badges)
  const pose = tiltPose(hasTilt(item) && !canTilt(def, item) ? { ...item, rx: 0, rz: 0 } : item);
  return (
    <group
      ref={rootRef}
      name={`item:${item.id}`}
      position={[item.x + pose.offset[0], drop + pose.offset[1], item.y + pose.offset[2]]}
      rotation={pose.rotation}
      {...pointer}
    >
      <group
        ref={frame.body}
        position={[0, elev, 0]}
        scale={[item.w / def.w, (item.h * cutK) / def.h, item.d / def.d]}
      >
        {!model.node && def.car && (
          <CarMesh
            spec={def.car}
            color={item.color}
            finish={finishOf(item.params, item.color ?? def.car.color)}
            level={frame.level}
            ghost={away}
            plate={plateOf(item.params)}
            fits={itemPlateFits(item.params)}
            editing={plateEditing}
          />
        )}
        <ItemParts
          item={item}
          def={def}
          knobs={knobs}
          away={away}
          emits={emits}
          fx={motion.fx}
          frame={frame}
          draw={draw}
          batch={batch}
        />
        {desk && (
          <DeskRig
            item={item}
            def={def}
            st={st}
            frame={frame}
            keypad={!edit}
            animate={!reduced && knobs.ambient}
          />
        )}
        {!model.node && item.kind === 'sn_barometer' && <Barometer state={st} edit={edit} />}
        {model.node}
        {cloth && clothEnv && model.copy && model.size && (
          <ClothDriver
            id={item.id}
            copy={model.copy}
            native={model.size}
            w={item.w}
            h={item.h}
            d={item.d}
            elev={elev}
            role={cloth.role}
            gather={cloth.gather}
            hang={cloth.hang}
            goal={motion.goals[layerOfRole(cloth.role)]}
            env={clothEnv}
          />
        )}
      </group>
      {def.rack && (
        <Suspense fallback={null}>
          <RackRig item={item} def={def} />
        </Suspense>
      )}
      {!model.node && def.critter && (
        <Critter item={item} def={def} ghost={away} edit={edit} elev={elev} />
      )}
      {model.missing && (
        <SceneHtml position={[0, Math.min(item.h + elev, 2.4) + 0.3, 0]}>
          <div
            className="badge"
            style={{ whiteSpace: 'pre-line', textAlign: 'center', lineHeight: 1.35 }}
          >
            {model.missing}
          </div>
        </SceneHtml>
      )}
      {cutK < 1 && <CutCap item={item} def={def} y={elev} />}
      {carrier && rootRef && (
        <DeskRide root={rootRef} deskId={carrier} base={drop + pose.offset[1]} />
      )}
      {desk && !edit && def.lift && (
        <DeskTip item={item} def={def} st={st} y={elev + (def.lift.hi * item.h) / def.h + 0.2} />
      )}
      {drive.heater && <HeatFx item={item} elev={elev} heat={frame.heat} />}
      {emits && (
        <LampLight
          frame={frame}
          clips={clips}
          litPoint={litPoint}
          castsPoint={castsPoint}
          lightY={lightY}
          x={emitter.x}
          z={emitter.z}
          drop={emitter.drop}
          volume={volume ? { span: Math.max(item.w, item.d), k: def.light?.k ?? 1 } : undefined}
        />
      )}
      {isModelLight(def) && hangsFromCeiling(item.kind, def) && <PendantCord top={elev + item.h} />}
      {!edit && lv.sensor && <SensorFx item={item} def={def} elev={elev} info={lv.sensor} />}
      {!edit && lv.run && <RunFx item={item} elev={elev} run={lv.run} />}
      {!edit && lv.wash && <WashFx item={item} elev={elev} wash={lv.wash} />}
      {away && (
        <DeviceMarker
          id={`${item.id}:away`}
          kind="badge"
          position={[0, item.h + elev + 0.3, 0]}
          label={`${label}: away`}
        >
          <div className="badge">away</div>
        </DeviceMarker>
      )}
      {st && !edit && !desk && !lv.sensor && !lv.wash && !away && (
        <ItemBadge
          item={item}
          st={st}
          label={label}
          y={Math.min(item.h * cutK + elev, 2.4) + 0.3}
          canToggle={canToggle}
          isCamera={isCamera}
          lit={lit}
          rgb={info.rgb}
          Icon={
            iconComponent(markerIconId(item.params, cls)) ??
            (echo ? SpeakerHighIcon : domainIcon(domain))
          }
          mdi={mdi}
          gesture={gesture}
          openCurtain={motion.curtainCard ? motion.openCurtain : null}
          toggle={toggle}
        />
      )}
      {!st && !edit && !lv.sensor && !lv.wash && (mdiOf(item.params) || iconOf(item.params)) && (
        <DeviceMarker
          id={`${item.id}:saved-icon`}
          kind="badge"
          position={[0, Math.min(item.h * cutK + elev, 2.4) + 0.3, 0]}
          label={def.label}
        >
          <span className="badge" data-saved-device-icon={item.id}>
            <DeviceGlyph item={item} />
          </span>
        </DeviceMarker>
      )}
    </group>
  );
}

/**
 * A pillar (column, riser) is part of the building shell, so it is lowered like the walls: always with Cut-away on, and with it off while the pillar stands on the camera's
 * side of the building (src/features/scene3d/domain/wall-facing.utils.ts). Same mesh, scaled from the floor (no geometry rebuilt), eased like the walls; the dark cap sits at the cut height once it is low.
 */
function PillarSquash({
  item,
  def,
  low,
  children,
}: {
  item: Item;
  def: Def;
  low: boolean;
  children: ReactNode;
}) {
  const ref = useRef<Group>(null);
  const lowered = low && item.h > WALL_CUT_H;
  useSquash(ref, lowered ? WALL_CUT_H / item.h : 1);
  return (
    <>
      <group ref={ref} name={`pillar:${item.id}`}>
        {children}
      </group>
      {lowered && (
        <group position={[item.x, 0, item.y]} rotation={[0, -item.rot * DEG, 0]}>
          <CutCap item={item} def={def} y={item.elev ?? 0} />
        </group>
      )}
    </>
  );
}

/** Memoised: dragging one piece in the furniture editor patches only that item, so the others keep their object identity and skip rendering. */
export default memo(function ItemMesh({ item }: { item: Item }) {
  const cutaway = useCutaway();
  const edit = useStore((s) => s.view !== 'live'); // the editing views show wall-mounted pieces too, so they can be picked
  const def = CATALOG[item.kind];
  const outOfSeason = useOutOfSeason(item.kind, !edit && item.params?.seasonal === true); // opt-in: hide a holiday piece outside its holiday window (live view only)
  const root = useRef<Group>(null); // the item's root group: Vacuum moves a robot vacuum along its route through it
  const iso = useIsoZone(); // Room mode: other rooms' furniture sinks away; the isolated room's wall pieces all show, so every device in it can be seen and touched
  const rooms = useRef<Group>(null);
  const lamp = useStore(
    (s) =>
      !!def &&
      emitsLight(item.entity, def, item.kind, item.entity ? s.states[item.entity] : undefined),
  );
  const rackClutter = useRackClutter(item); // a rack is open: the pieces standing in front of it sink out of the way, like another room's furniture in Room mode
  useIsoSink(rooms, useIsoItemGone(item.id) || rackClutter, lamp); // a lamp's group stays in the scene (flat): a hidden light would recompile every material
  const wallGone = useWallPieceGone(item, !!def?.wall, cutaway); // a piece hangs on its wall, so it goes while that wall is cut (Cut-away All, or the automatic cut), unless a device on the wall holds it up (the wall never lowers)
  const pillarCut = useAutoCut(def?.pillar ? item.id : undefined) === 'cut'; // Cut-away off: a pillar on the camera's side of the building is lowered
  if (!def || outOfSeason || item.mount) return null; // a mounted piece of equipment is drawn by its rack's rig
  if (wallGone && def.wall && !edit && !iso)
    return def.cat === 'Sensors' ? <SensorStub item={item} /> : null; // the wall's piece goes with the wall; a sensor keeps its badge
  // stairs stay whole (you need to see where they lead); other solid parts are cut down with Cut-away on; pillars ease in PillarSquash instead
  const inner = (
    <ItemInner
      item={item}
      def={def}
      cut={cutaway && !!def.solid && !def.stair && !def.pillar && !def.rack} // a rack is furniture with its equipment inside: it is never lowered like a column
      rootRef={root}
    />
  );
  return (
    <group ref={rooms}>
      {def.pillar ? (
        <PillarSquash item={item} def={def} low={cutaway || pillarCut}>
          {inner}
        </PillarSquash>
      ) : (
        inner
      )}
      {isVacuumKind(item.kind) && <Vacuum item={item} root={root} />}
      {/^sec_(cam|doorbell)/.test(item.kind) && <CameraFov item={item} />}
      {isPresenceKind(item.kind) && <SensorField item={item} />}
    </group>
  );
});
