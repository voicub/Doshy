import { createHash } from 'node:crypto';
import type {
  BackupPart,
  BundleDashboard,
  BundlePlan,
  BundleResource,
} from '@/features/backup/domain/backup.model';
import type { Snapshot } from '@/features/backup/domain/backup.repository.interface';
import { bundleEntries } from '@/features/backup/domain/backup-build.utils';
import type { ByteSource } from '@/features/backup/domain/zip-reader.utils';
import { zipChunks, type ZipEntry } from '@/features/backup/domain/zip-writer.utils';

export const NOW = new Date(2026, 5, 15, 10, 30, 0);

/** The whole zip of some entries as one buffer. */
export async function zipBytes(entries: readonly ZipEntry[]): Promise<Buffer> {
  const parts: Uint8Array[] = [];
  for await (const c of zipChunks(entries, NOW)) parts.push(c);
  return Buffer.concat(parts);
}

export const memorySource = (buf: Uint8Array): ByteSource => ({
  size: buf.length,
  read: (offset, length) => buf.subarray(offset, offset + length),
});

export const entry = (name: string, data: string | Uint8Array): ZipEntry => {
  const bytes = typeof data === 'string' ? Buffer.from(data) : data;
  return { name, size: bytes.length, data: () => bytes };
};

export const sha = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');

/** A GLB-looking file (the check only reads the first bytes). */
export const glb = (marker = 'a') =>
  Buffer.concat([Buffer.from('glTF'), Buffer.from(marker.repeat(40))]);

export const plan = (marker: string, kinds: string[] = []) => ({
  walls: [],
  openings: [],
  rooms: [],
  items: kinds.map((kind, i) => ({ id: `i${i}`, kind })),
  marker,
});

export const dash = (
  id: number,
  name: string,
  over: Partial<BundleDashboard> = {},
): BundleDashboard => ({
  id,
  name,
  icon: 'house',
  color: '#336699',
  description: '',
  home: false,
  sort: id,
  thumb: null,
  ...over,
});

export const bundlePlan = (dashboardId: number, over: Partial<BundlePlan> = {}): BundlePlan => ({
  dashboardId,
  format: 3,
  rev: 5,
  updatedAt: 1000,
  plan: plan(`plan${dashboardId}`),
  view: null,
  versions: [],
  ...over,
});

export function resource(
  id: string,
  kind: string,
  name: string,
  data: Uint8Array,
  mime: string,
  over: Partial<BundleResource> = {},
) {
  const info: BundleResource = {
    id,
    kind,
    name,
    mime,
    hash: sha(data),
    size: data.length,
    meta: {},
    createdAt: 1700000000000,
    ...over,
  };
  return { info, read: () => data };
}

export const piece = (kind: string, model?: string) =>
  resource(
    kind,
    'piece',
    kind,
    Buffer.from(
      JSON.stringify({
        kind,
        name: kind,
        ...(model ? { model: { id: model, ext: 'glb', bytes: 44 } } : {}),
      }),
    ),
    'application/json',
  );

export const emptySnapshot = (): Snapshot => ({
  dashboards: [],
  plans: [],
  mobile: [],
  settings: {},
  resources: [],
});

/** A bundle zip built from a snapshot the way the export does. */
export async function bundleZip(
  s: Partial<Snapshot>,
  include: readonly BackupPart[] = [
    'plans',
    'pieces',
    'models',
    'pictures',
    'mobile',
    'preferences',
  ],
): Promise<Buffer> {
  return zipBytes(
    bundleEntries({ ...emptySnapshot(), ...s }, include, { appVersion: '9.9.9', createdAt: NOW }),
  );
}
