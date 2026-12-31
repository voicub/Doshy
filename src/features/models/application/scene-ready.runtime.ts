import type { IModelTemplates } from '@/features/models/domain/model-templates.service.interface';
import type { Template } from '@/features/models/domain/model-template.model';
import { PREFETCH_CAP, runLimited } from '@/features/models/domain/scene-ready.utils';
import { useSceneReady, type GateOutcome } from './scene-ready.store';

/**
 * One thing the splash waits for. `load` fetches and decodes it (at most `PREFETCH_CAP` at a time), `warm` then readies it for the first frame (shaders, GPU pictures: one
 * after the other, never while another model is being fetched in the same slot), and `release` gives back what it holds once the scene has taken over.
 */
/** The gate's last key: the scene's own shaders, compiled once every model is in (`finale` of `startSceneGate`). */
export const SCENE_KEY = 'scene:programs';

export type GateJob = {
  key: string;
  load: () => Promise<GateOutcome>;
  warm?: () => Promise<void>;
  release: () => void;
};

/**
 * Starts the gate for `jobs`: the store waits for every key (at most `maxMs`; `shorten` can cut that), the jobs load `PREFETCH_CAP` at a time and warm one at a time.
 * Returns the function that gives every hold back, called when the splash has gone (the placed pieces hold their own by then). A job that has not started by then never
 * starts: the pieces ask for their own files.
 */
export function startSceneGate(
  jobs: readonly GateJob[],
  maxMs: number,
  finale?: () => Promise<void>,
): () => void {
  const sceneAfter = jobs.length > 0 ? finale : undefined; // nothing imported to wait for: the gate opens at once, as before
  let stopped = false;
  let warming: Promise<void> = Promise.resolve();
  const settle = (key: string, outcome: GateOutcome) =>
    useSceneReady.getState().settle(key, outcome);
  useSceneReady
    .getState()
    .begin([...jobs.map((j) => j.key), ...(sceneAfter ? [SCENE_KEY] : [])], maxMs);
  void runLimited(jobs, PREFETCH_CAP, async (job) => {
    if (stopped) return;
    const outcome = await job.load().catch((): GateOutcome => 'failed');
    const warm = job.warm;
    if (outcome !== 'loaded' || !warm) return settle(job.key, outcome);
    warming = warming.then(async () => {
      if (!stopped) await warm().catch(() => undefined); // a failed warm-up only costs the hitch it was meant to hide
      settle(job.key, 'loaded');
    });
  }).then(async () => {
    if (!sceneAfter || stopped) return;
    await warming; // every model is in place: now the whole scene, compiled in one go
    await sceneAfter().catch(() => undefined);
    settle(SCENE_KEY, 'loaded');
  });
  return () => {
    stopped = true;
    for (const job of jobs) job.release();
  };
}

/**
 * The job for one stored model: fetched and parsed through the shared template cache (so the placed copies reuse it), then `warm`ed on the renderer while the splash
 * is up. A model that is missing or unreadable is `failed`: it counts as settled and its piece keeps the stand-in.
 */
export function modelJob(
  id: string,
  templates: IModelTemplates,
  warm: (tpl: Template) => Promise<void>,
): GateJob {
  let asked = false;
  let released = false;
  let tpl: Template | null = null;
  return {
    key: id,
    load: async () => {
      if (released) return 'failed';
      asked = true;
      tpl = await templates.acquire(id);
      return tpl ? 'loaded' : 'failed';
    },
    warm: async () => {
      if (tpl) await warm(tpl);
    },
    release: () => {
      released = true;
      if (asked) templates.release(id);
    },
  };
}
