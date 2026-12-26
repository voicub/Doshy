import { isRecord } from '@/core/utils/guards.utils';
import type { ModelSourceId } from './model-source.model';
import { isSearchChoice } from './model-source-info.utils';

/** A merged search has one page link per library; they travel as one text (base64url JSON) in `cursor`. */
export type SourceCursors = Partial<Record<ModelSourceId, string>>;

export const MAX_PACKED_CURSOR = 1500;
export const MAX_SOURCE_CURSOR = 400;

/** The page links as one text of at most 1500 characters; when they do not fit, the longest links are dropped (those libraries then simply stop paging). */
export function packCursors(cursors: Record<string, string>): string {
  const entries = Object.entries(cursors).filter(([, v]) => v.length <= MAX_SOURCE_CURSOR);
  for (;;) {
    const text = Buffer.from(JSON.stringify(Object.fromEntries(entries)), 'utf8').toString(
      'base64url',
    );
    if (text.length <= MAX_PACKED_CURSOR || !entries.length) return entries.length ? text : '';
    entries.sort((a, b) => b[1].length - a[1].length);
    entries.shift();
  }
}

/** The page links of a packed cursor, or null when it is not one (not base64url JSON, an unknown library, a link that is not a short text, nothing in it). */
export function unpackCursors(text: string): SourceCursors | null {
  if (!text || text.length > MAX_PACKED_CURSOR || !/^[A-Za-z0-9_-]+$/.test(text)) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(Buffer.from(text, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!isRecord(raw)) return null;
  const out: SourceCursors = {};
  for (const [id, v] of Object.entries(raw)) {
    if (!isSearchChoice(id) || id === 'all') return null;
    if (typeof v !== 'string' || !v || v.length > MAX_SOURCE_CURSOR) return null;
    out[id] = v;
  }
  return Object.keys(out).length ? out : null;
}
