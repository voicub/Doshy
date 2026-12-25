import { BUNDLE_FORMAT, FILES, HASH_RE, MAX_DOC_BYTES } from './backup.constants';
import { PART_KINDS, type BackupPart, type Manifest } from './backup.model';
import type { Snapshot, SnapshotResource } from './backup.repository.interface';
import { readmeText, resourcesCsv } from './backup-readme.utils';
import type { ZipEntry } from './zip-writer.utils';

const bytes = (text: string) => Buffer.from(text, 'utf8');
const json = (v: unknown, pretty: boolean) =>
  bytes(JSON.stringify(v, null, pretty ? 2 : undefined) + '\n');
const fixed = (name: string, data: Uint8Array): ZipEntry => ({
  name,
  size: data.length,
  data: () => data,
});

const RESOURCE_PARTS = ['pieces', 'models', 'pictures'] as const;

/** The resources of the selected parts, one per id. */
export function selectedResources(s: Snapshot, include: readonly BackupPart[]): SnapshotResource[] {
  const kinds: string[] = RESOURCE_PARTS.filter((p) => include.includes(p)).flatMap((p) => [
    ...PART_KINDS[p],
  ]);
  return s.resources.filter((r) => kinds.includes(r.info.kind));
}

/** The first JSON document of the bundle that an import would refuse for its size (plans.json holds every plan and its saved versions), or null. Export refuses it up front. */
export function oversizedDocument(
  entries: readonly Pick<ZipEntry, 'name' | 'size'>[],
): string | null {
  return (
    entries.find((e) => !e.name.startsWith('resources/') && e.size > MAX_DOC_BYTES)?.name ?? null
  );
}

export type BuildMeta = { appVersion: string; createdAt: Date };

/**
 * The files of a bundle for the selected parts, in the order they are written: README, manifest, the documents, then the stored files (each distinct
 * file once, named by its SHA-256, even when several resources share it). Contents are read lazily, so building the list reads no file.
 */
export function bundleEntries(
  s: Snapshot,
  include: readonly BackupPart[],
  meta: BuildMeta,
): ZipEntry[] {
  const resources = selectedResources(s, include);
  const files = new Map<string, SnapshotResource>();
  for (const r of resources) if (!files.has(r.info.hash)) files.set(r.info.hash, r);
  const count = (part: BackupPart) =>
    resources.filter((r) =>
      (PART_KINDS as Record<string, readonly string[]>)[part]?.includes(r.info.kind),
    ).length;
  const versions = include.includes('plans')
    ? s.plans.reduce((n, p) => n + p.versions.length, 0)
    : 0;
  const manifest: Manifest = {
    app: 'doshy',
    format: BUNDLE_FORMAT,
    appVersion: meta.appVersion,
    createdAt: meta.createdAt.toISOString(),
    include: [...include],
    counts: {
      ...(include.includes('plans') ? { plans: s.dashboards.length, savedVersions: versions } : {}),
      ...(include.includes('pieces') ? { pieces: count('pieces') } : {}),
      ...(include.includes('models') ? { models: count('models') } : {}),
      ...(include.includes('pictures') ? { pictures: count('pictures') } : {}),
      ...(include.includes('mobile') ? { mobileDashboards: s.mobile.length } : {}),
      ...(include.includes('preferences') ? { preferences: Object.keys(s.settings).length } : {}),
      ...(files.size ? { files: files.size } : {}),
    },
  };

  const out: ZipEntry[] = [
    fixed(FILES.readme, bytes(readmeText(manifest))),
    fixed(FILES.manifest, json(manifest, true)),
  ];
  if (include.includes('plans')) {
    out.push(fixed(FILES.dashboards, json({ dashboards: s.dashboards }, true)));
    out.push(fixed(FILES.plans, json({ plans: s.plans }, false)));
  }
  if (include.includes('mobile'))
    out.push(fixed(FILES.mobile, json({ mobileDashboards: s.mobile }, true)));
  if (include.includes('preferences'))
    out.push(fixed(FILES.settings, json({ settings: s.settings }, true)));
  if (resources.length) {
    const infos = resources.map((r) => r.info);
    out.push(fixed(FILES.resourcesIndex, json({ resources: infos }, true)));
    out.push(fixed(FILES.resourcesCsv, bytes(resourcesCsv(infos))));
    for (const [hash, r] of files) {
      if (!HASH_RE.test(hash)) throw new Error('a stored file has no valid hash');
      out.push({ name: `resources/${hash}`, size: r.info.size, data: r.read });
    }
  }
  return out;
}
