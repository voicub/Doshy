import { useEffect, useState } from 'react';
import { countTriangles, OFFER_MAX_TRIANGLES } from '@/features/catalog/domain/split-piece.utils';
import type { PartsDetection } from '@/features/models/domain/model-parts.model';
import type { Template } from '@/features/models/domain/model-template.model';

/** A moment after the form shows the model, so reading it is never held up by the search for parts. */
const START_DELAY_MS = 300;

/**
 * Looks for the parts of a model the import form just read, in the background (cancelable, chunked by the engine). The detection when the model has two or more
 * parts, else null. Not tried for a model over 200 000 triangles (the owner can still split it from My pieces) or while `tpl` is null.
 */
export function usePartsOffer(tpl: Template | null): PartsDetection | null {
  const [found, setFound] = useState<{ tpl: Template; detection: PartsDetection } | null>(null);
  useEffect(() => {
    if (!tpl || countTriangles(tpl.root) > OFFER_MAX_TRIANGLES) return;
    const ctl = new AbortController();
    const timer = setTimeout(() => {
      void import('@/features/models/domain/model-parts-detect.utils')
        .then(({ detectParts }) => detectParts(tpl.root, { signal: ctl.signal }))
        .then((detection) => {
          if (!ctl.signal.aborted && detection.parts.length > 1) setFound({ tpl, detection });
        })
        .catch(() => undefined); // the offer is a convenience: a model it cannot read simply gets none
    }, START_DELAY_MS);
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
  }, [tpl]);
  return found && found.tpl === tpl ? found.detection : null;
}
