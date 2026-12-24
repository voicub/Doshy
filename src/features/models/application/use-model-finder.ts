import { useEffect, useMemo, useRef, useState } from 'react';
import { getInjection } from '@/core/di/container';
import { useQuality } from '@/core/lib/quality.store';
import '@/features/models/domain/models.module';
import {
  finderProblem,
  isAbort,
  type ModelFinderError,
} from '@/features/models/domain/model-finder.errors';
import type {
  HomeFilterId,
  IModelFinderClient,
  ImportDetail,
  PickedModel,
} from '@/features/models/domain/model-finder.model';
import {
  chipFilters,
  DEFAULT_FINDER_FILTERS,
  isSearchable,
  mergeHits,
  toFinderQuery,
  type FinderFilters,
} from '@/features/models/domain/model-finder-query.utils';
import { defaultDetail } from '@/features/models/domain/model-budget.utils';
import { parseModelRef } from '@/features/models/domain/model-ref.utils';
import type { SearchHit } from '@/features/models/domain/model-library.model';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import { importModel } from './model-finder-import.utils';

const client = getInjection<IModelFinderClient>(MODELS_TYPES.FinderClient);

/** A typed search waits for a pause this long; a chip or an option searches at once. */
export const SEARCH_DELAY_MS = 350;

export type ModelFinderOptions = {
  initialFilter?: HomeFilterId;
  initialQuery?: string;
  onPicked: (m: PickedModel) => void;
};

export type ModelFinder = {
  filters: FinderFilters;
  /** Change some controls; the words are searched after a pause, the rest at once. */
  setFilters: (patch: Partial<FinderFilters>) => void;
  /** The chip or words are enough to search (the server refuses less). */
  searchable: boolean;
  hits: SearchHit[];
  /** Cursor of the next page, if there is one. */
  next: string | null;
  searching: boolean;
  searched: boolean;
  /** Can this server download models (is the Sketchfab token set)? True until a search says otherwise. */
  canDownload: boolean;
  error: ModelFinderError | null;
  showMore: () => void;
  detail: ImportDetail;
  setDetail: (d: ImportDetail) => void;
  importing: boolean;
  progress: { f: number; label: string };
  importError: ModelFinderError | null;
  /** The text is a Sketchfab link or model id, so Enter downloads it instead of searching. */
  pastedUid: string | null;
  /** Download, optimise and hand over a model (a link or id works too). */
  use: (hit: Pick<SearchHit, 'uid'>) => Promise<void>;
  /** Stop the download in progress. */
  cancel: () => void;
  /** Search again (after an error or after the token was added). */
  retry: () => void;
};

/** The search, paging and import of the home model finder. Pure parts: `model-finder-query.utils.ts`, `model-finder-import.utils.ts`. */
export function useModelFinder({
  initialFilter,
  initialQuery = '',
  onPicked,
}: ModelFinderOptions): ModelFinder {
  const [filters, setAll] = useState<FinderFilters>({
    ...DEFAULT_FINDER_FILTERS,
    q: initialQuery,
    ...chipFilters(initialFilter),
  });
  const [typed, setTyped] = useState(initialQuery.trim()); // the words once the typing paused
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [canDownload, setCanDownload] = useState(true);
  const [error, setError] = useState<ModelFinderError | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [detail, setDetail] = useState<ImportDetail>(() =>
    defaultDetail(useQuality.getState().tier),
  );
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState({ f: 0, label: '' });
  const [importError, setImportError] = useState<ModelFinderError | null>(null);
  const searchCtl = useRef<AbortController | null>(null);
  const importCtl = useRef<AbortController | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setTyped(filters.q.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(t);
  }, [filters.q]);

  const { filter, license, maxTriangles, pbr } = filters;
  const asked = useMemo<FinderFilters>(
    () => ({ q: typed, filter, license, maxTriangles, pbr }),
    [typed, filter, license, maxTriangles, pbr],
  );
  const pastedUid = parseModelRef(filters.q);
  const searchable = isSearchable(asked) && !parseModelRef(typed);

  useEffect(() => {
    if (!searchable) return;
    const ctl = new AbortController();
    searchCtl.current = ctl;
    setSearching(true);
    setError(null);
    client
      .search(toFinderQuery(asked), ctl.signal)
      .then((page) => {
        if (ctl.signal.aborted) return;
        setHits(page.hits);
        setNext(page.next);
        setCanDownload(page.canDownload);
        setSearched(true);
      })
      .catch((e: unknown) => {
        if (!ctl.signal.aborted && !isAbort(e))
          setError(finderProblem(e, 'The search did not work. Try again in a minute.'));
      })
      .finally(() => {
        if (searchCtl.current === ctl) setSearching(false);
      });
    return () => ctl.abort();
  }, [asked, searchable, attempt]);

  const showMore = () => {
    if (!next || searching) return;
    const ctl = new AbortController();
    searchCtl.current = ctl;
    setSearching(true);
    client
      .search(toFinderQuery(asked, next), ctl.signal)
      .then((page) => {
        if (ctl.signal.aborted) return;
        setHits((shown) => mergeHits(shown, page.hits));
        setNext(page.next);
        setCanDownload(page.canDownload);
      })
      .catch((e: unknown) => {
        if (!ctl.signal.aborted && !isAbort(e))
          setError(finderProblem(e, 'The next page did not load. Try again in a minute.'));
      })
      .finally(() => {
        if (searchCtl.current === ctl) setSearching(false);
      });
  };

  const run = useRef(0); // bumped by Cancel and on close: an import that finishes after it is thrown away
  const use: ModelFinder['use'] = async (hit) => {
    if (importing) return;
    const mine = ++run.current;
    const stale = () => mine !== run.current;
    const ctl = new AbortController();
    importCtl.current = ctl;
    setImporting(true);
    setImportError(null);
    setProgress({ f: 0.05, label: 'Downloading from Sketchfab' });
    try {
      const picked = await importModel(
        client,
        hit.uid,
        detail,
        (f, label) => !stale() && setProgress({ f, label }),
        ctl.signal,
      );
      if (!stale()) onPicked(picked);
    } catch (e) {
      if (!stale() && !isAbort(e))
        setImportError(finderProblem(e, 'That model could not be prepared. Try another one.'));
    } finally {
      if (!stale()) setImporting(false);
    }
  };

  const cancel = () => {
    run.current++;
    importCtl.current?.abort();
    setImporting(false);
  };

  // closing the finder drops the search and any import still running
  useEffect(
    () => () => {
      run.current++;
      searchCtl.current?.abort();
      importCtl.current?.abort();
    },
    [],
  );

  return {
    filters,
    setFilters: (patch) => setAll((f) => ({ ...f, ...patch })),
    searchable,
    hits: searchable ? hits : [],
    next,
    searching,
    searched,
    canDownload,
    error,
    showMore,
    detail,
    setDetail,
    importing,
    progress,
    importError,
    pastedUid,
    use,
    cancel,
    retry: () => setAttempt((n) => n + 1),
  };
}
