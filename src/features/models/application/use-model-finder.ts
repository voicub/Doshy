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
import type {
  DownloadRequest,
  LinkCredit,
  ModelHit,
  ModelSourceId,
  SourceChoice,
  SourceReport,
} from '@/features/models/domain/model-source.model';
import { mergeReports, type StatusList } from '@/features/models/domain/model-finder-source.utils';
import {
  chipFilters,
  DEFAULT_FINDER_FILTERS,
  isSearchable,
  mergeHits,
  toFinderQuery,
  type FinderFilters,
} from '@/features/models/domain/model-finder-query.utils';
import { defaultDetail } from '@/features/models/domain/model-budget.utils';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import { downloadLabel, hitRequest, importModel, pastedRequest } from './model-finder-import.utils';
import { useSourceStatus } from './use-source-status';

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
  hits: ModelHit[];
  /** What happened to each library of the search (failed, needs a key, results left out). */
  reports: SourceReport[];
  /** Which libraries this server can use (null until known). */
  status: StatusList;
  /** "Check again": ask the server about the keys again and search again. */
  checkAgain: () => void;
  /** The "From a link" panel is open instead of the search. */
  linkMode: boolean;
  setLinkMode: (on: boolean) => void;
  /** Cursor of the next page, if there is one. */
  next: string | null;
  searching: boolean;
  searched: boolean;
  error: ModelFinderError | null;
  showMore: () => void;
  detail: ImportDetail;
  setDetail: (d: ImportDetail) => void;
  importing: boolean;
  progress: { f: number; label: string };
  importError: ModelFinderError | null;
  /** The library whose key the last import lacked, when it said so. */
  importKeyFor: ModelSourceId | null;
  /** The text is a Sketchfab link or id, or a page of another library, so Enter downloads it instead of searching. */
  pasted: DownloadRequest | null;
  /** Download, optimise and hand over a model of a result (or a pasted reference). */
  use: (hit: Pick<ModelHit, 'source' | 'uid'>) => Promise<void>;
  /** The same for "From a link". */
  importLink: (url: string, credit: LinkCredit) => Promise<void>;
  /** Download a pasted reference: the one in the search box, or the `text` just pasted. */
  importPasted: (text?: string) => Promise<void>;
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
  const [hits, setHits] = useState<ModelHit[]>([]);
  const [reports, setReports] = useState<SourceReport[]>([]);
  const [linkMode, setLinkMode] = useState(false);
  const [importFrom, setImportFrom] = useState<ModelSourceId | null>(null);
  const { status, refresh } = useSourceStatus(client);
  const [next, setNext] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState<ModelFinderError | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [detail, setDetail] = useState<ImportDetail>(() =>
    defaultDetail(useQuality.getState().tier),
  );
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState({ f: 0, label: '' });
  const [importError, setImportError] = useState<ModelFinderError | null>(null);
  const searchCtl = useRef<AbortController | null>(null);
  const shownFrom = useRef<SourceChoice>(DEFAULT_FINDER_FILTERS.source); // the library the hits on screen came from
  const importCtl = useRef<AbortController | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setTyped(filters.q.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(t);
  }, [filters.q]);

  const { source, filter, license, maxTriangles, pbr } = filters;
  const asked = useMemo<FinderFilters>(
    () => ({ source, q: typed, filter, license, maxTriangles, pbr }),
    [source, typed, filter, license, maxTriangles, pbr],
  );
  const pasted = pastedRequest(filters.q);
  const searchable = !linkMode && isSearchable(asked) && !pastedRequest(typed);

  useEffect(() => {
    if (!searchable) return;
    const ctl = new AbortController();
    searchCtl.current = ctl;
    setSearching(true);
    setError(null);
    if (shownFrom.current !== asked.source) {
      shownFrom.current = asked.source; // another library: its predecessor's hits and notes must not stay on screen
      setHits([]);
      setReports([]);
      setNext(null);
      setSearched(false);
    }
    client
      .search(toFinderQuery(asked), ctl.signal)
      .then((page) => {
        if (ctl.signal.aborted) return;
        setHits(page.hits);
        setReports(page.sources);
        setNext(page.next);
        setSearched(true);
      })
      .catch((e: unknown) => {
        if (ctl.signal.aborted || isAbort(e)) return;
        setHits([]);
        setReports([]);
        setNext(null);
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
        setReports((shown) => mergeReports(shown, page.sources));
        setNext(page.next);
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
  const start = async (request: DownloadRequest) => {
    if (importing) return;
    const mine = ++run.current;
    const stale = () => mine !== run.current;
    const ctl = new AbortController();
    importCtl.current = ctl;
    setImporting(true);
    setImportError(null);
    setImportFrom(request.source === 'url' ? null : request.source);
    setProgress({ f: 0.05, label: downloadLabel(request) });
    try {
      const picked = await importModel(
        client,
        request,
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
  const use: ModelFinder['use'] = async (hit) => {
    const request = hitRequest(hit);
    if (request) await start(request);
  };
  const importLink: ModelFinder['importLink'] = (url, credit) =>
    start({ source: 'url', url: url.trim(), credit });
  const importPasted = async (text?: string) => {
    const request = text === undefined ? pasted : pastedRequest(text);
    if (request) await start(request);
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
    reports: searchable ? reports : [],
    status,
    checkAgain: () => {
      void refresh();
      setAttempt((n) => n + 1);
    },
    linkMode,
    setLinkMode,
    next,
    searching,
    searched,
    error,
    showMore,
    detail,
    setDetail,
    importing,
    progress,
    importError,
    importKeyFor:
      importError?.code === 'needs_token'
        ? 'sketchfab'
        : importError?.code === 'needs_key'
          ? importFrom
          : null,
    pasted,
    use,
    importLink,
    importPasted,
    cancel,
    retry: () => setAttempt((n) => n + 1),
  };
}
