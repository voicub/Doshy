'use client';
import { Canvas, useFrame, type RootState } from '@react-three/fiber';
import { Suspense, lazy, memo, useCallback, useMemo, useRef, useState } from 'react';
import { clamp } from '@/core/utils/math-util.utils';
import { Object3D, Vector3, type DirectionalLight, type HemisphereLight } from 'three';
import { useExplodedActive } from '@/core/lib/exploded.store';
import { useKnobs, useQuality, reportRenderer, isLite, knobsFor } from '@/core/lib/quality.store';
import { framePolicy, frameFlags, type FramePolicy } from '@/core/lib/frame-pacer.utils';
import { useVp } from '@/core/hooks/use-vp';
import { probe } from '@/features/scene3d/presentation/dev-probe.utils';
import { planBounds } from '@/features/plans/domain/geometry.utils';
import type { Environment } from '@/features/plans/domain/plan-view-state.model';
import { useStore } from '@/features/plans/application/plans.store';
import ModelLodDriver from '@/features/scene3d/presentation/model-lod-driver';
import BatchScope from '@/features/scene3d/presentation/batch-scope';
import Levels from '@/features/scene3d/presentation/levels';
import ItemMesh from './item-mesh';
import { baseElevation } from '@/features/plans/domain/stairs.utils';
import Scatter from '@/features/scene3d/presentation/scatter';
import GroundAreas from '@/features/garden/presentation/ground-areas';
import SeasonGarden from '@/features/vegetation/presentation/season/season-garden';
import Surroundings from '@/features/site/presentation/surroundings';
import { useSurroundings } from '@/features/site/application/use-surroundings';
import FoliageDriver from '@/features/vegetation/presentation/foliage-driver';
import HolidayDecor from '@/features/vegetation/presentation/season/holiday-decor';
import { useSkySettings } from '@/features/sky/application/sky-settings.store';
import CloudShadows from '@/features/weather/presentation/cloud-shadows';
import SkyDriver from '@/features/sky/presentation/sky-driver';
import NightSky from '@/features/sky/presentation/night-sky';
import SkyBackdrop from '@/features/sky/presentation/sky-backdrop';
import Weather from '@/features/weather/presentation/weather';
import AmbientLife from '@/features/ambient/presentation/ambient-life';
import { live } from '@/features/sky/domain/sky-live.runtime';
import GardenGround from '@/features/garden/presentation/garden-ground';
import QualityGovernor from '@/features/scene3d/presentation/quality-governor';
import FrameDriver from '@/features/scene3d/presentation/frame-driver';
import { GlGuard, GlNotice } from '@/features/scene3d/presentation/gl-status';
import { useFramePaused } from '@/features/scene3d/application/use-frame-paused';
import { useFrameWatchdog } from '@/features/scene3d/application/use-frame-watchdog';
import Rig from '@/features/scene3d/presentation/rig';
import SnapshotBridge from '@/features/snapshots/presentation/snapshot-bridge';
import StudioFloor from '@/features/scene3d/presentation/studio-floor';
import EditOverlay from '@/features/plan-editor/presentation/edit/edit-overlay';
import FurnitureEditor3D from '@/features/plan-editor/presentation/edit/furniture-editor-3d';
import SelectionPicker from '@/features/plan-editor/presentation/edit/selection-picker';
import Flows from '@/features/energy/presentation/flows';
import EnergyFlow from '@/features/energy/presentation/energy-flow';
import PipesLayer from '@/features/utilities/presentation/pipes-layer';
import { useLiveLayer } from '@/features/live/application/live-layer.store';
import DeclutterLayer from '@/features/scene3d/presentation/declutter-layer';
import { FacingDriver } from '@/features/scene3d/presentation/facing-driver';
import ItemPulse from '@/features/devices/presentation/item-pulse';
import OccupancyFigures from '@/features/occupancy/presentation/occupancy-figures';
import AlertFx from '@/features/alerts/presentation/alert-fx';
import SunHeat from '@/features/daylight/presentation/sun-heat';
import FootprintHalo from '@/features/scene3d/presentation/footprint-halo';
import LiveInset from '@/features/scene3d/presentation/live-inset';
import AnnotationPins from '@/features/scene3d/presentation/annotation-pins';
import MaintenanceMarkers from '@/features/maintenance/presentation/maintenance-markers';
import { useThemeColors } from '@/core/hooks/use-theme-colors';
import { STUDIO_BACKDROP } from '@/features/garden/domain/studio-look.utils';
import { useWalkActive, useWalking } from '@/features/walkthrough/application/walk.store';
import { switchPlan } from '@/features/plans/application/active-plan.store';
import { useSceneReady } from '@/features/models/application/scene-ready.store';
import SceneWarm from './scene-warm';

const WalkLayer = lazy(() => import('@/features/walkthrough/presentation/walk-layer')); // the first-person camera and the lift ride: downloaded the first time somebody walks

// The post stack (postprocessing, N8AO, god rays: ~400 KB) is only mounted by the tiers that draw through it; Eco draws straight to the screen and never downloads it. Started at once for the other tiers, in parallel with the rest of the scene.
const loadPostFx = () => import('@/features/scene3d/presentation/post-fx');
if (typeof window !== 'undefined' && knobsFor(useQuality.getState()).fx !== 'none')
  void loadPostFx();
const PostFx = lazy(loadPostFx);

// Image based lighting (drei Environment, HDR and EXR loaders): Eco has none and never downloads it; the other tiers start it at once, in parallel with the rest of the scene.
const loadSceneEnv = () => import('./scene-env');
if (typeof window !== 'undefined') {
  const k = knobsFor(useQuality.getState());
  if (k.ibl || k.studioEnv) void loadSceneEnv();
}
const SceneEnv = lazy(loadSceneEnv);

const GARDEN_SHADOW_EXTENT = 32; // items on the lawn and drive cast and receive sun shadows this far (m) around the building centre
const STUDIO_SHADOW_MARGIN = 14; // metres of sun shadow beyond the building's corners on the studio ground
const WALK_ECO_DPR = 0.85; // Eco draws a walkthrough a little coarser: first person fills the whole screen with near surfaces, which costs more than the isometric view
const BACKDROP: Record<Environment, string> = { studio: STUDIO_BACKDROP, garden: '#0a0c11' };

/** How far the sun (directional, so only its shadow camera cares) stands from the flat: casters nearer to the sun than SUN_DISTANCE - 0.5 m (the shadow camera's near plane) cast a shadow, so it must reach past the neighbours that cast shadows (SiteBuildings SHADOW_M plus a block's depth). */
const SUN_DISTANCE = 60;
/** Eco and Light: the sun's shadow map is redrawn once the sun has moved this far (m^2, at SUN_DISTANCE: about a third of a degree), besides when the scene changed. */
const SUN_REDRAW_M2 = 0.1;
/** Eco: the sun's shadow map covers the building and this many metres around it. */
const TIGHT_SHADOW_MARGIN = 9;

const NO_ENV_FILL = 1.45;
/** Sun (moon at night) and fill follow the live sky: direction, colour and strength are written each frame, never through React. `onSun` hands the sun light to whoever needs its shadow map (the god rays). */
function Lighting({
  cx,
  cz,
  extent,
  garden,
  onSun,
}: {
  cx: number;
  cz: number;
  extent: number;
  garden: boolean;
  onSun: (light: DirectionalLight | null) => void;
}) {
  const { shadowMap, shadowSoft, studioEnv, shadows } = useKnobs();
  // Every tier redraws the sun's shadow map only when something that casts a shadow may have changed (the camera alone never does) or the sun has moved: a still scene costs no shadow pass, a swaying plant one per tier's `shadowMs` (src/core/lib/frame-pacer.utils.ts). It is the sun's own flag, so the lamps' shadow maps keep their own schedule.
  const radius = clamp((shadowSoft * shadowMap) / (2 * extent), 1, 12); // texels of filter for a constant soft edge in metres
  const target = useMemo(() => new Object3D(), []);
  const hemi = useRef<HemisphereLight>(null);
  const sun = useRef<DirectionalLight | null>(null);
  const sunRef = useCallback(
    (light: DirectionalLight | null) => {
      sun.current = light;
      if (light) {
        light.shadow.autoUpdate = false;
        light.shadow.needsUpdate = true; // a new light (or a new map size) draws its first shadow at once
      }
      onSun(light);
    },
    [onSun],
  );
  const fill = useRef<DirectionalLight>(null);
  const drawnSun = useRef(new Vector3(Infinity, 0, 0)); // where the sun stood when its shadow map was last drawn
  useFrame(() => {
    const L = live.look;
    const d = live.sunDir;
    if (hemi.current) {
      hemi.current.color.copy(L.hemiSky);
      hemi.current.groundColor.copy(L.hemiGround);
      hemi.current.intensity = L.hemiI * (studioEnv ? 1 : NO_ENV_FILL); // without the soft-box environment the fill light is a little stronger, so shadows do not go dull
    }
    if (sun.current) {
      sun.current.position.set(
        cx + d.x * SUN_DISTANCE,
        d.y * SUN_DISTANCE,
        cz + d.z * SUN_DISTANCE,
      );
      sun.current.color.copy(L.sunC);
      sun.current.intensity = L.sunI;
      if (
        frameFlags.shadowsDirty ||
        drawnSun.current.distanceToSquared(sun.current.position) > SUN_REDRAW_M2
      ) {
        sun.current.shadow.needsUpdate = true;
        drawnSun.current.copy(sun.current.position);
      }
    }
    if (fill.current) {
      fill.current.position.set(
        cx - d.x * SUN_DISTANCE * 0.8,
        Math.max(0.25, d.y * 0.6) * SUN_DISTANCE,
        cz - d.z * SUN_DISTANCE * 0.8,
      );
      fill.current.color.copy(L.fillC);
      fill.current.intensity = L.fillI;
    }
  });
  return (
    <>
      <hemisphereLight ref={hemi} />
      <primitive object={target} position={[cx, 0, cz]} />
      <directionalLight
        key={`${extent}-${garden}-${shadowMap}`}
        ref={sunRef}
        target={target}
        castShadow={shadows}
        shadow-mapSize={[shadowMap, shadowMap]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-radius={radius}
        shadow-camera-left={-extent}
        shadow-camera-right={extent}
        shadow-camera-top={extent}
        shadow-camera-bottom={-extent}
        shadow-camera-near={0.5}
        shadow-camera-far={SUN_DISTANCE + 70}
      />
      <directionalLight ref={fill} target={target} />
    </>
  );
}

/** The canvas's WebGL context: a 24/7 display will lose it some day (driver reset, sleep, memory pressure). Say so in plain words, and build the view again when it comes back. */
function useGlRecovery(direct: boolean) {
  const [epoch, setEpoch] = useState(0); // a new epoch builds the whole canvas again (a clean graphics context)
  const [lost, setLost] = useState(false);
  const rebuild = () => {
    setLost(false);
    setEpoch((n) => n + 1);
  };
  const canvasKey = `${epoch}-${direct}`;
  const keyRef = useRef(canvasKey);
  keyRef.current = canvasKey; // written during render, before the replaced canvas is torn down
  const onCreated = ({ gl, scene, camera, get }: RootState) => {
    const mine = keyRef.current;
    gl.localClippingEnabled = true;
    probe({
      gl,
      scene,
      camera,
      get,
      store: useStore,
      switchPlan,
      sky: useSkySettings,
      quality: useQuality,
    });
    reportRenderer(gl.getContext());
    gl.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      if (keyRef.current === mine) setLost(true); // a canvas that was replaced (new epoch, tier switch) is thrown away on purpose and releases its context: not a loss
    });
    gl.domElement.addEventListener('webglcontextrestored', () => {
      if (keyRef.current === mine) rebuild();
    });
  };
  return { epoch, lost, rebuild, onCreated };
}

type Frame = { cx: number; cz: number; half: number };

/** Everything inside the canvas: sky, lights, ground, the building and its levels, weather, the editors' 3D parts and the post stack. */
function SceneContents({
  frame,
  extent,
  pace,
  direct,
}: {
  frame: Frame;
  extent: number;
  pace: FramePolicy;
  direct: boolean;
}) {
  const k = useKnobs();
  const plan = useStore((s) => s.plan);
  const environment = useStore((s) => s.environment);
  const view = useStore((s) => s.view);
  const powerLayer = useLiveLayer((s) => s.layer === 'power'); // the power lines (energy flows) belong to the Power layer of the Live view
  const garden = environment === 'garden';
  const [sun, setSun] = useState<DirectionalLight | null>(null); // the sun's light, once mounted (a new one replaces it when the shadow map is rebuilt)
  const surroundings = useSurroundings() !== null;
  const walking = useWalkActive(); // first person: the isometric view's floating labels are off and the walker's camera is mounted
  const inside = useWalking(); // in first person (the flight in too) there is no rain, snow or fog haze drawn over the picture: the weather's particles are not mounted at all
  const lifted = useExplodedActive(); // the exploded view lifts the storeys and layers: what is drawn in world coordinates beside them (power flows, pipes, pins, the editors) would hang in the air, so it waits
  const themed = useThemeColors(); // the Studio's clear colour follows the HUD theme (read once per theme change); the garden's sky logic is untouched
  const backdrop = garden ? BACKDROP.garden : themed.sceneBackdrop;
  return (
    <>
      <color attach="background" args={[backdrop]} />
      <SkyDriver backdrop={backdrop} sky={garden} />
      {garden && <SkyBackdrop cx={frame.cx} cz={frame.cz} covered={surroundings} />}
      {k.nightSky !== 0 && <NightSky level={k.nightSky} />}
      <QualityGovernor />
      <FrameDriver {...pace} />
      <ModelLodDriver />
      <Rig />
      <FacingDriver />
      <SnapshotBridge />
      {walking ? (
        <Suspense fallback={null}>
          <WalkLayer />
        </Suspense>
      ) : (
        <DeclutterLayer />
      )}
      <Lighting cx={frame.cx} cz={frame.cz} extent={extent} garden={garden} onSun={setSun} />
      {(k.ibl || k.studioEnv) && (
        <Suspense fallback={null}>
          <SceneEnv garden={garden} ibl={k.ibl} />
        </Suspense>
      )}
      <FoliageDriver />
      {garden ? (
        <>
          <GardenGround cx={frame.cx} cz={frame.cz} covered={surroundings} />
          <Surroundings />
          <Scatter plan={plan} />
          <SeasonGarden cx={frame.cx} cz={frame.cz} />
          {k.ambient && <CloudShadows cx={frame.cx} cz={frame.cz} />}
        </>
      ) : (
        <StudioFloor cx={frame.cx} cz={frame.cz} />
      )}
      <GroundAreas />
      <FootprintHalo />
      <BatchScope>
        <Levels ItemMesh={ItemMesh} />
      </BatchScope>
      <SceneWarm />
      {!lifted && <AnnotationPins />}
      {!walking && !lifted && <MaintenanceMarkers />}
      <group position-y={baseElevation(plan)}>
        <HolidayDecor />
      </group>
      {!inside && <Weather cx={frame.cx} cz={frame.cz} half={frame.half} />}
      {view === 'live' && !lifted && <AmbientLife />}
      {view === 'furniture' && !lifted && <FurnitureEditor3D />}
      {view === 'ha' && !lifted && <SelectionPicker />}
      {!lifted && (view === 'ha' || (view === 'live' && powerLayer)) && (
        <Flows interactive={view === 'ha'} />
      )}
      {!lifted && <EnergyFlow />}
      {!lifted && <PipesLayer />}
      {!lifted && <ItemPulse />}
      {view === 'live' && !lifted && <OccupancyFigures />}
      {view === 'live' && !lifted && <LiveInset />}
      {!lifted && <AlertFx />}
      {!lifted && <SunHeat />}
      {!direct && (
        <Suspense fallback={null}>
          <PostFx sun={sun} />
        </Suspense>
      )}
    </>
  );
}

/** SceneContents with its props compared: the HUD around the canvas re-renders often (a panel opens, a number ticks) and must not drag the whole scene along. */
const Contents = memo(SceneContents);

/** The 3D view: the canvas, its recovery from a lost graphics context, and the editors' overlays. Memoised for the same reason: it has no props, so it renders only for its own stores. */
const Scene3D = memo(function Scene3D() {
  const k = useKnobs();
  const tier = useQuality((s) => s.tier);
  const { vp, kiosk } = useVp();
  const policy = useMemo(() => framePolicy(tier, vp, kiosk), [tier, vp, kiosk]);
  const holding = useSceneReady((s) => s.phase === 'waiting'); // the loading splash covers the scene until the models are in: frames drawn behind it only compete with parsing and warming them
  const paused = useFramePaused() || holding;
  const plan = useStore((s) => s.plan);
  const environment = useStore((s) => s.environment);
  const view = useStore((s) => s.view);
  const garden = environment === 'garden';
  const walking = useWalkActive();
  const lifted = useExplodedActive();
  const direct = k.fx === 'none'; // drawn straight to the screen: no post stack, so the browser's own multisampling and the materials' tone mapping do the work
  const { epoch, lost, rebuild, onCreated } = useGlRecovery(direct);
  useFrameWatchdog(!paused, rebuild); // a view that stops drawing, could not start, or lost its graphics for good is built again by itself

  // Frame the building (walls), not the lawn.
  const frame = useMemo(() => {
    const b = planBounds(plan) ?? { x0: 4, y0: 4, x1: 16, y1: 12 };
    return {
      cx: (b.x0 + b.x1) / 2,
      cz: (b.y0 + b.y1) / 2,
      half: Math.hypot(b.x1 - b.x0, b.y1 - b.y0) / 2,
    };
  }, [plan]);
  const extent = k.shadowTight
    ? Math.max(8, Math.ceil(frame.half + TIGHT_SHADOW_MARGIN))
    : garden
      ? GARDEN_SHADOW_EXTENT
      : Math.max(8, Math.ceil(frame.half + STUDIO_SHADOW_MARGIN));

  return (
    <>
      <GlGuard key={epoch} onRetry={rebuild}>
        <Canvas
          key={`${direct ? 'direct' : 'post'}-${k.antialias ? 'aa' : 'plain'}-${k.shadows ? 'sh' : 'flat'}`} // the multisampling is fixed when the GL context is made, and the shadow shaders when the materials compile: a change of either builds the canvas again
          shadows={k.shadows ? 'percentage' : false}
          flat={!direct}
          frameloop={paused || lost ? 'never' : 'demand'} // the FrameDriver (src/features/scene3d/presentation/frame-driver.tsx) asks for every frame: a still scene idles, a moving one draws at the tier's rate
          dpr={
            k.pixelRatio < 1
              ? k.pixelRatio
              : walking && isLite(tier)
                ? WALK_ECO_DPR
                : [1, k.pixelRatio]
          } // below 1 (software drawing) a fixed smaller render size; otherwise the screen's own ratio up to the tier's cap (Eco walks a little coarser)
          gl={{ antialias: direct && k.antialias, powerPreference: 'high-performance' }}
          onCreated={onCreated}
        >
          <Contents frame={frame} extent={extent} pace={policy} direct={direct} />
        </Canvas>
      </GlGuard>
      {lost && (
        <GlNotice
          title="The 3D view lost its graphics connection"
          text="This can happen when the computer sleeps or runs short of graphics memory. It usually comes back by itself. If it does not, rebuild the view."
          action="Rebuild the 3D view"
          onAction={rebuild}
        />
      )}
      {(view === 'furniture' || view === 'ha') && !lifted && <EditOverlay view={view} />}
    </>
  );
});

export default Scene3D;
