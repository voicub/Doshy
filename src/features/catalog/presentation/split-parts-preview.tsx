'use client';
import { OrbitControls } from '@react-three/drei';
import { Canvas, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import { Box3, Mesh, Vector3, type Group, type Material, type Object3D } from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useThemeColors } from '@/core/hooks/use-theme-colors';
import { useKnobs } from '@/core/lib/quality.store';
import type { PartsDetection } from '@/features/models/domain/model-parts.model';
import type { Template } from '@/features/models/domain/model-template.model';

/** Past this many parts the preview is not drawn (each part is a geometry copy for the dialog's lifetime); the list still works. */
export const PREVIEW_MAX_PARTS = 80;
const GHOST_OPACITY = 0.14;

type Skin = { m: Material; opacity: number; transparent: boolean; depthWrite: boolean };
type Built = { id: string; object: Group; skins: Skin[] };

/** Gives every mesh of a part its own copy of its materials (the pictures stay shared), so ghosting a part never changes the model itself. */
function ownMaterials(o: Object3D): Skin[] {
  const skins: Skin[] = [];
  o.traverse((c) => {
    if (!(c instanceof Mesh)) return;
    const own = (Array.isArray(c.material) ? c.material : [c.material]).map((m: Material) =>
      m.clone(),
    );
    c.material = Array.isArray(c.material) ? own : own[0];
    for (const m of own)
      skins.push({ m, opacity: m.opacity, transparent: m.transparent, depthWrite: m.depthWrite });
  });
  return skins;
}

/** One object per part, built when the dialog opens and freed when it closes. */
function useBuilt(tpl: Template, detection: PartsDetection): Built[] {
  const [built, setBuilt] = useState<Built[]>([]);
  useEffect(() => {
    let live = true;
    let free: (() => void) | null = null;
    void import('@/features/models/domain/model-parts-extract.utils').then((engine) => {
      if (!live) return;
      const made = detection.parts.map((p) => {
        const object = engine.buildPartObject(tpl.root, detection, p.id);
        return { id: p.id, object, skins: ownMaterials(object) };
      });
      free = () =>
        made.forEach((b) => {
          b.skins.forEach((s) => s.m.dispose());
          engine.disposePartObject(b.object);
        });
      setBuilt(made);
    });
    return () => {
      live = false;
      setBuilt([]);
      free?.();
    };
  }, [tpl, detection]);
  return built;
}

type SceneProps = {
  tpl: Template;
  detection: PartsDetection;
  selected: ReadonlySet<string>;
  focus: string | null;
  ghost: boolean;
  onTap: (id: string) => void;
  onFocus: (id: string) => void;
};

/** Frames everything once: the camera looks at the middle of all parts from a corner, far enough for the biggest side. */
function useFrameAll(detection: PartsDetection) {
  const { camera, invalidate } = useThree();
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null;
  useEffect(() => {
    if (!controls) return;
    const box = new Box3();
    for (const p of detection.parts) {
      box.expandByPoint(new Vector3(...p.min));
      box.expandByPoint(new Vector3(...p.max));
    }
    const mid = box.getCenter(new Vector3());
    const far = Math.max(...box.getSize(new Vector3()).toArray(), 0.05) * 2.2;
    controls.target.copy(mid);
    camera.position.set(mid.x + far * 0.7, mid.y + far * 0.6, mid.z + far);
    controls.minDistance = far * 0.2;
    controls.maxDistance = far * 4;
    controls.update();
    invalidate();
  }, [controls, detection, camera, invalidate]);
}

function PartsScene({ tpl, detection, selected, focus, ghost, onTap, onFocus }: SceneProps) {
  const { bg, accent, studioLine } = useThemeColors();
  const invalidate = useThree((s) => s.invalidate);
  const built = useBuilt(tpl, detection);
  useFrameAll(detection);

  // selected parts keep their own materials, the others are hidden or faint; the canvas draws on demand, so ask for a frame
  useEffect(() => {
    for (const b of built) {
      const on = selected.has(b.id);
      b.object.visible = on || ghost;
      for (const s of b.skins) {
        s.m.transparent = on ? s.transparent : true;
        s.m.opacity = on ? s.opacity : GHOST_OPACITY;
        s.m.depthWrite = on ? s.depthWrite : false;
        s.m.needsUpdate = true;
      }
    }
    invalidate();
  }, [built, selected, ghost, invalidate]);

  const box = useMemo(() => {
    const p = detection.parts.find((q) => q.id === focus);
    return p ? new Box3(new Vector3(...p.min), new Vector3(...p.max)) : null;
  }, [detection, focus]);
  const size = useMemo(() => Math.max(1, Math.ceil(Math.max(tpl.size.x, tpl.size.z) * 2)), [tpl]);

  const hit = (id: string) => ({
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      onTap(id);
    },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      onFocus(id);
    },
  });

  return (
    <>
      <color attach="background" args={[bg]} />
      <hemisphereLight args={['#ffffff', '#445566', 1.4]} />
      <directionalLight position={[2, 4, 3]} intensity={2} />
      <gridHelper args={[size, size * 10, studioLine, studioLine]} />
      {built.map((b) => (
        <group key={b.id} {...hit(b.id)}>
          <primitive object={b.object} />
        </group>
      ))}
      {box && <box3Helper args={[box, accent]} />}
      <OrbitControls
        makeDefault
        enablePan={false}
        enableDamping={false}
        maxPolarAngle={Math.PI / 2 - 0.02}
      />
    </>
  );
}

/**
 * The small 3D view of the Split parts dialog: the chosen parts with their own materials, the others hidden or faint, the part the owner is on outlined in the
 * accent colour. Tapping a part ticks or unticks it. Draws on demand and without shadows, at the pixel ratio the quality tier allows.
 */
export default function SplitPartsPreview(props: SceneProps) {
  const knobs = useKnobs();
  return (
    <Canvas
      frameloop="demand"
      dpr={[1, knobs.pixelRatio]}
      camera={{ position: [2, 1.6, 2.4], fov: 40, near: 0.01, far: 200 }}
      aria-label="3D preview of the parts"
    >
      <PartsScene {...props} />
    </Canvas>
  );
}
