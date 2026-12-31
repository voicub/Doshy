'use client';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { Mesh, Texture, type Camera, type Object3D, type Scene, type WebGLRenderer } from 'three';
import { useQuality } from '@/core/lib/quality.store';
import { TIER_MODEL_BUDGET } from '@/features/models/domain/model-budget.utils';
import { instanceOf } from '@/features/models/domain/model-load.utils';
import type { Template } from '@/features/models/domain/model-template.model';
import { SHOWN_FRAMES } from '@/features/models/domain/scene-ready.utils';
import { useSceneReady } from '@/features/models/application/scene-ready.store';
import { setWarmer } from './scene-warm.runtime';

const COMPILE_GIVE_UP_MS = 4_000; // a context that never answers must not hold the splash

const texturesOf = (root: Object3D): Texture[] => {
  const found = new Set<Texture>();
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material])
      for (const v of Object.values(m)) if (v instanceof Texture) found.add(v);
  });
  return [...found];
};

const sleep = (ms: number) => {
  const { promise, resolve } = Promise.withResolvers<void>();
  setTimeout(resolve, ms);
  return promise;
};

/**
 * What a model costs the first frame it is drawn: its shaders (compiled here, in parallel where the browser can) and its pictures (uploaded to the GPU one at a time, the
 * main thread free in between). Done on a copy of the model the placed pieces are clones of (same geometry, materials and pictures), with the real scene's lights, while the splash is up.
 */
async function warm(gl: WebGLRenderer, camera: Camera, scene: Scene, tpl: Template, far: boolean) {
  const copy = instanceOf(tpl, far ? 'far' : 'near'); // shares everything with the pieces that will be drawn; nothing of it needs freeing
  await Promise.race([gl.compileAsync(copy, camera, scene), sleep(COMPILE_GIVE_UP_MS)]);
  for (const tex of texturesOf(copy)) {
    gl.initTexture(tex);
    await sleep(0);
  }
}

/** The scene as it stands (every placed piece, with its model in place): one compile for all of it, so the first frame the splash lets through does not stop to build shaders. */
async function warmWholeScene(gl: WebGLRenderer, camera: Camera, scene: Scene): Promise<void> {
  await Promise.race([gl.compileAsync(scene, camera), sleep(COMPILE_GIVE_UP_MS)]);
}

/** Counts the frames drawn once the splash may go: the real models on screen for a couple of them, then it leaves. Mounted only while it counts, so a running scene has no extra per frame work. */
function FrameCount() {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => invalidate(), [invalidate]); // a still scene draws nothing by itself
  useFrame(() => useSceneReady.getState().noteFrame());
  return null;
}

/** Inside the canvas: lets the loading gate warm models on this renderer, and counts the frames drawn after the gate opened. Renders nothing. */
export default function SceneWarm() {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const scene = useThree((s) => s.scene);
  const far = useQuality((s) => TIER_MODEL_BUDGET[s.tier].far);
  useEffect(() => {
    setWarmer(
      (tpl) => warm(gl, camera, scene, tpl, far),
      () => warmWholeScene(gl, camera, scene),
    );
    return () => setWarmer(null);
  }, [gl, camera, scene, far]);
  const counting = useSceneReady((s) => s.phase === 'ready' && s.frames < SHOWN_FRAMES);
  return counting ? <FrameCount /> : null;
}
