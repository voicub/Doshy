import type { Template } from '@/features/models/domain/model-template.model';

/**
 * The bridge between the models the splash waits for and the 3D canvas that will draw them: the canvas (`SceneWarm`, scene-warm.tsx) registers a function that
 * compiles a model's shaders and uploads its pictures on the real renderer, and the gate calls `warmTemplate` for each model once it is parsed. A model that is
 * parsed before the canvas exists waits for it, but never for longer than `CANVAS_WAIT_MS` since the first one asked (no canvas, say no WebGL, must not hold the splash).
 */
export type Warmer = (tpl: Template) => Promise<void>;
/** Compiles the shaders of everything the scene holds right now (the placed pieces, the shell, the garden), in parallel where the browser can. */
export type SceneWarmer = () => Promise<void>;

export const CANVAS_WAIT_MS = 3_000;

let warmer: Warmer | null = null;
let sceneWarmer: SceneWarmer | null = null;
let giveUpAt = 0;
const waiting = new Set<() => void>();

/** The canvas says it can warm models now (`null`: it is gone). */
export function setWarmer(next: Warmer | null, scene: SceneWarmer | null = null): void {
  warmer = next;
  sceneWarmer = scene;
  if (next) for (const wake of [...waiting]) wake();
}

/** Warms `tpl` on the canvas's renderer; resolves without doing anything when there is no canvas within the wait. */
export async function warmTemplate(tpl: Template): Promise<void> {
  if (!warmer) {
    giveUpAt ||= Date.now() + CANVAS_WAIT_MS;
    const { promise, resolve } = Promise.withResolvers<void>();
    const wake = () => {
      clearTimeout(timer);
      waiting.delete(wake);
      resolve();
    };
    const timer = setTimeout(wake, Math.max(0, giveUpAt - Date.now()));
    waiting.add(wake);
    await promise;
  }
  await warmer?.(tpl);
}

/** Warms the whole scene on the canvas's renderer; resolves at once when there is no canvas (the models' wait already spent its share). */
export async function warmScene(): Promise<void> {
  await sceneWarmer?.();
}

/** Forget the shared deadline (tests). */
export function resetWarmer(): void {
  warmer = null;
  sceneWarmer = null;
  giveUpAt = 0;
  for (const wake of [...waiting]) wake();
}
