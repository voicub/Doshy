import { useCallback, useEffect, useState } from 'react';
import type { Template } from '@/features/models/domain/model-template.model';

/** A moment after the form shows the model, so reading it is never held up by the look for hidden parts. */
const START_DELAY_MS = 300;

export type HiddenInside = {
  /** Triangles that cannot be seen from outside, and all the model's triangles (null while it is still being measured). */
  report: { removed: number; total: number } | null;
  busy: boolean;
  /** How many triangles the last "remove" took out (null before). */
  done: number | null;
  error: string | null;
  /** Removes the hidden parts: the model is optimised again without them and handed to `onKeep` as a .glb. */
  remove: () => Promise<void>;
};

const cancelled = () => new Error('cancelled');
const nextTask = () => new Promise<void>((r) => setTimeout(r, 0));

/**
 * The import form's "Remove hidden inside parts": measures, in the background and in slices, how many triangles of the model just read cannot be seen from outside
 * (`interiorReport`), and on request optimises the near level again without them (`optimiseModelRoot` with `interior`). Both stay in step with `tpl`: a new model starts over.
 */
export function useHiddenInside(
  tpl: Template | null,
  onKeep: (glb: ArrayBuffer) => void,
): HiddenInside {
  const [found, setFound] = useState<{ tpl: Template; removed: number; total: number } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!tpl) return;
    let stopped = false;
    const timer = setTimeout(() => {
      void Promise.all([
        import('@/features/models/domain/model-interior-scene.utils'),
        import('@/features/models/domain/model-load.utils'),
      ])
        .then(([{ interiorReport }, { instanceOf }]) =>
          interiorReport(instanceOf(tpl, 'near'), {
            tick: async () => {
              if (stopped) throw cancelled();
              await nextTask();
            },
          }),
        )
        .then((r) => !stopped && setFound({ tpl, ...r }))
        .catch(() => undefined); // a convenience: a model it cannot measure simply gets no offer
    }, START_DELAY_MS);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [tpl]);

  const remove = useCallback(async () => {
    if (!tpl || busy) return;
    setBusy(true);
    setError(null);
    try {
      const [{ optimiseModelRoot }, { instanceOf }] = await Promise.all([
        import('@/features/models/domain/model-optimise.utils'),
        import('@/features/models/domain/model-load.utils'),
      ]);
      const glb = await optimiseModelRoot(instanceOf(tpl, 'near'), 'high', undefined, undefined, {
        interior: true,
      });
      setDone(found?.tpl === tpl ? found.removed : null);
      onKeep(glb);
    } catch {
      setError('The hidden parts could not be removed. The model stays as it is.');
    } finally {
      setBusy(false);
    }
  }, [tpl, busy, found, onKeep]);

  return { report: found && found.tpl === tpl ? found : null, busy, done, error, remove };
}
