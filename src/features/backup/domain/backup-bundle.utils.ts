import { HttpError } from '@/core/services/http/http.errors';
import {
  FILES,
  MAX_DOC_BYTES,
  MAX_ENTRIES,
  MAX_ENTRY_BYTES,
  MAX_RATIO,
  MAX_UNPACKED_BYTES,
  RESOURCE_PATH,
} from './backup.constants';
import type { Bundle, BundleResource } from './backup.model';
import {
  parseDashboards,
  parseManifest,
  parseMobile,
  parsePlans,
  parseResourcesIndex,
  parseSettings,
} from './backup-docs.utils';
import {
  readZipDirectory,
  readZipEntry,
  type ByteSource,
  type ZipFileEntry,
  type ZipLimits,
} from './zip-reader.utils';

export const BUNDLE_LIMITS: ZipLimits = {
  maxEntries: MAX_ENTRIES,
  maxEntryBytes: MAX_ENTRY_BYTES,
  maxUnpackedBytes: MAX_UNPACKED_BYTES,
  maxRatio: MAX_RATIO,
};

const KNOWN: ReadonlySet<string> = new Set(Object.values(FILES));
const MAX_NOTES = 20;

/** A bundle opened for reading: its validated documents, and where each stored file sits in the zip (by SHA-256). */
export type OpenBundle = { bundle: Bundle; files: ReadonlyMap<string, ZipFileEntry> };

const missing = (name: string) =>
  new HttpError(400, 'bad_bundle', `That file is not a Doshy bundle (${name} is missing).`);

/**
 * Opens a zip as a Doshy bundle: checks the zip itself (limits, names), reads and validates `manifest.json` and the documents the manifest says are
 * in it, and lists the stored files. Never reads a stored file (Apply does, one at a time). Files that are not part of the format are not read; they
 * are reported in `bundle.notes` so the person knows they were ignored.
 */
export function readBundle(src: ByteSource, limits: ZipLimits = BUNDLE_LIMITS): OpenBundle {
  const entries = new Map(readZipDirectory(src, limits).map((e) => [e.name, e]));
  const doc = (name: string): string | null => {
    const e = entries.get(name);
    if (!e) return null;
    if (e.size > MAX_DOC_BYTES)
      throw new HttpError(413, 'too_big', `${name} is too large to import.`);
    return Buffer.from(readZipEntry(src, e)).toString('utf8');
  };

  const manifestText = doc(FILES.manifest);
  if (manifestText === null) throw missing(FILES.manifest);
  const manifest = parseManifest(FILES.manifest, manifestText);
  const has = (part: (typeof manifest.include)[number]) => manifest.include.includes(part);

  const need = (name: string): string => {
    const text = doc(name);
    if (text === null) throw missing(name);
    return text;
  };
  const dashboards = has('plans') ? parseDashboards(FILES.dashboards, need(FILES.dashboards)) : [];
  const plans = has('plans') ? parsePlans(FILES.plans, need(FILES.plans)) : [];
  const mobile = has('mobile') ? parseMobile(FILES.mobile, need(FILES.mobile)) : [];
  const settings = has('preferences') ? parseSettings(FILES.settings, need(FILES.settings)) : {};

  const notes: string[] = [];
  const files = new Map<string, ZipFileEntry>();
  for (const e of entries.values()) {
    const m = RESOURCE_PATH.exec(e.name);
    if (m) files.set(m[1], e);
    else if (!KNOWN.has(e.name)) notes.push(`${e.name} (not part of the bundle format)`);
  }

  let resources: BundleResource[] = [];
  const indexText = doc(FILES.resourcesIndex);
  if (indexText !== null) {
    const listed = parseResourcesIndex(FILES.resourcesIndex, indexText);
    resources = listed.flatMap((r) => {
      const file = files.get(r.hash);
      if (!file) {
        notes.push(`${r.name} (its file is missing from the bundle)`);
        return [];
      }
      return [{ ...r, size: file.size }];
    });
    const used = new Set(listed.map((r) => r.hash));
    for (const h of files.keys())
      if (!used.has(h)) notes.push(`resources/${h} (not listed in the index)`);
  } else if (files.size) notes.push('stored files without an index (they cannot be used)');

  const shown =
    notes.length > MAX_NOTES
      ? [...notes.slice(0, MAX_NOTES), `and ${notes.length - MAX_NOTES} more`]
      : notes;
  return {
    bundle: { manifest, dashboards, plans, mobile, settings, resources, notes: shown },
    files,
  };
}
