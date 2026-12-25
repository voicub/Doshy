import { MAX_BUNDLE_BYTES, MAX_VERSIONS_PER_PLAN } from './backup.constants';
import {
  PART_KINDS,
  type BackupEstimate,
  type BackupPart,
  type ResourcePart,
} from './backup.model';
import type { LibrarySummary } from './backup.repository.interface';

/** README, manifest and the zip's end record: a few KB whatever is chosen. */
const BASE_BYTES = 4096;
/** The directory entries, the index and csv lines of one stored file: about this many bytes besides the file. */
const PER_FILE = 650;
const PER_PLAN = 700; // identity row, thumbnail excluded
const THUMB = 24 * 1024;
const MOBILE_BASE = 2200;
const MOBILE_CARD = 320;
const PER_ENTRY_NAME = 24;

const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);

/**
 * What each part adds to the zip, worked out from sizes alone (no plan text or file is read), within a few percent: the plan text is written compact, the
 * stored files exactly. The export itself announces the exact length before it sends a byte.
 */
export function estimateBundle(s: LibrarySummary): BackupEstimate {
  const resourcePart = (part: ResourcePart) => {
    const kinds: readonly string[] = PART_KINDS[part];
    const rows = s.resources.filter((r) => kinds.includes(r.kind));
    const distinct = new Map(rows.map((r) => [r.hash, r.size]));
    return { count: rows.length, bytes: sum([...distinct.values()]) + rows.length * PER_FILE };
  };
  const parts: Record<BackupPart, { count: number; bytes: number }> = {
    plans: {
      count: s.plans.length,
      bytes: sum(
        s.plans.map(
          (p) =>
            p.bytes +
            sum(p.versionBytes.slice(0, MAX_VERSIONS_PER_PLAN)) +
            PER_PLAN +
            (p.thumb ? THUMB : 0),
        ),
      ),
    },
    pieces: resourcePart('pieces'),
    models: resourcePart('models'),
    pictures: resourcePart('pictures'),
    mobile: {
      count: s.mobile.length,
      bytes: sum(s.mobile.map((m) => MOBILE_BASE + m.cards * MOBILE_CARD)),
    },
    preferences: { count: s.preferences.count, bytes: s.preferences.bytes },
  };
  return { parts, baseBytes: BASE_BYTES + PER_ENTRY_NAME * 8, limit: MAX_BUNDLE_BYTES };
}
