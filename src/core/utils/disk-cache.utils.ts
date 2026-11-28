export type CacheFile = { path: string; size: number; mtimeMs: number };

/** The default cap of a bounded disk cache folder. */
export const CACHE_CAP_BYTES = 300 * 1024 * 1024;

/** Which cached files to delete (oldest first) so that what is left plus `incoming` bytes fits the cap. */
export function evictionPlan(
  files: readonly CacheFile[],
  incoming: number,
  cap = CACHE_CAP_BYTES,
): string[] {
  let total = incoming;
  for (const f of files) total += f.size;
  const out: string[] = [];
  for (const f of [...files].sort((a, b) => a.mtimeMs - b.mtimeMs)) {
    if (total <= cap) break;
    out.push(f.path);
    total -= f.size;
  }
  return out;
}
