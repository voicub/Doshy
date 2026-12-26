import { formatCount } from './model-budget.utils';
import { MODEL_SOURCES, sourceInfo } from './model-source-info.utils';
import type {
  ModelHit,
  ModelSourceId,
  SourceChoice,
  SourceInfo,
  SourceReport,
  SourceStatus,
} from './model-source.model';

/** `null` is "not known yet" (the status has not arrived): nothing is blocked before the server has said so. */
export type StatusList = readonly SourceStatus[] | null;

export type ChipState = 'ready' | 'needs-key';

/** Can this server use that library right now? A library with no key is always ready; a keyed one only when `/api/models/status` says so. */
function isReady(id: ModelSourceId, status: StatusList): boolean {
  if (!sourceInfo(id).needsKey || status === null) return true;
  return status.find((s) => s.id === id)?.ready === true;
}

/** The state of one chip: "All", "From a link" and "From my computer" are always ready (a keyed library inside "All" simply says so in a note). */
export const chipState = (source: SourceChoice | 'url' | 'file', status: StatusList): ChipState =>
  source === 'all' || source === 'url' || source === 'file' || isReady(source, status)
    ? 'ready'
    : 'needs-key';

/** The standard PBR filter is enforced by Sketchfab only, so it is shown only while Sketchfab can be in view. */
export const pbrApplies = (source: SourceChoice): boolean =>
  source === 'all' || source === 'sketchfab';

/** The libraries whose credit line must show now: the chosen one, and any with a hit on screen. A merged view with no Sketchfab hit says nothing about Sketchfab. */
export function creditsInView(
  choice: SourceChoice,
  hits: readonly Pick<ModelHit, 'source'>[],
): (NonNullable<SourceInfo['credit']> & { id: ModelSourceId })[] {
  const shown = new Set<ModelSourceId>(choice === 'all' ? hits.map((h) => h.source) : [choice]);
  const out: (NonNullable<SourceInfo['credit']> & { id: ModelSourceId })[] = [];
  for (const s of MODEL_SOURCES)
    if (s.credit && shown.has(s.id)) out.push({ id: s.id, ...s.credit });
  return out;
}

const KEY_CODES: readonly string[] = ['needs_key', 'needs_token'];

/** Plain sentences for the sources that failed, needed a key or left results out. */
export function sourceNotes(reports: readonly SourceReport[], status: StatusList): string[] {
  const notes: string[] = [];
  let hidden = 0;
  let heavy = 0;
  for (const r of reports) {
    hidden += r.hidden;
    heavy += r.heavy ?? 0;
    if (!r.error) continue;
    const { label, key } = sourceInfo(r.id);
    const kind = r.id === 'sketchfab' ? 'a token' : 'a key';
    if (KEY_CODES.includes(r.error.code) || (key && !isReady(r.id, status)))
      notes.push(`${label} needs ${kind}`);
    else notes.push(`${label} did not answer`);
  }
  if (hidden > 0)
    notes.push(`${hidden} ${hidden === 1 ? 'result' : 'results'} hidden: format not supported`);
  if (heavy > 0)
    notes.push(
      `${heavy} ${heavy === 1 ? 'result is' : 'results are'} over the triangle limit: raise Size to see ${heavy === 1 ? 'it' : 'them'}`,
    );
  return notes;
}

/** Reports of a next page joined to the earlier ones: counts add up, the latest "more" wins, an error stays. */
export function mergeReports(
  shown: readonly SourceReport[],
  page: readonly SourceReport[],
): SourceReport[] {
  const out = new Map(shown.map((r) => [r.id, r]));
  for (const r of page) {
    const was = out.get(r.id);
    out.set(
      r.id,
      was
        ? {
            ...r,
            count: was.count + r.count,
            hidden: was.hidden + r.hidden,
            ...(was.heavy || r.heavy ? { heavy: (was.heavy ?? 0) + (r.heavy ?? 0) } : {}),
            error: r.error ?? was.error,
          }
        : r,
    );
  }
  return [...out.values()];
}

/** Why "Use this model" is off for a hit, or null when it works. */
export function cardBlock(hit: Pick<ModelHit, 'source'>, status: StatusList): string | null {
  if (hit.source === 'url' || isReady(hit.source, status)) return null;
  return hit.source === 'sketchfab'
    ? 'Needs a Sketchfab token (see the steps above)'
    : 'Needs a key';
}

/** The keyed libraries in view (chosen, or with a hit on screen) that have no key yet: each gets its "Add a key" panel. */
export function keyHelpSources(
  choice: SourceChoice,
  hits: readonly Pick<ModelHit, 'source'>[],
  status: StatusList,
): ModelSourceId[] {
  const shown = new Set<ModelSourceId>(choice === 'all' ? hits.map((h) => h.source) : [choice]);
  return MODEL_SOURCES.filter((s) => s.needsKey && shown.has(s.id) && !isReady(s.id, status)).map(
    (s) => s.id,
  );
}

/** "8k triangles", or "triangles unknown" when the library does not say. */
export const trianglesLabel = (faces: number | null): string =>
  faces === null ? 'triangles unknown' : `${formatCount(faces)} triangles`;

/** The real size in centimetres ("120 x 60 x 80 cm"), from metres. */
export const sizeLabel = (m: readonly [number, number, number]): string =>
  `${m.map((v) => Math.round(v * 100)).join(' x ')} cm`;
