import { describe, expect, it } from 'vitest';
import { cleanPiece } from '@/features/catalog/domain/custom-catalog.utils';
import { readBundle } from '@/features/backup/domain/backup-bundle.utils';
import { readZipEntry } from '@/features/backup/domain/zip-reader.utils';
import { bundleZip, memorySource, resource } from './backup-zip.harness';

const sources = [
  {
    type: 'polypizza',
    id: 'aB3dE5gH7j',
    name: 'Low chair',
    authors: 'Kenney',
    authorUrl: 'https://poly.pizza/u/Kenney',
    license: 'by',
    licenseLabel: 'CC BY 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/3.0/',
    url: 'https://poly.pizza/m/aB3dE5gH7j',
  },
  {
    type: 'smithsonian',
    id: '3d_package:12345678-1234-1234-1234-123456789abc',
    name: 'Old vase',
    license: 'cc0',
    url: 'https://3d.si.edu/object/3d/old-vase',
  },
  { type: 'nasa', id: '3D Models/Apollo/Lander.glb', name: 'Lander', license: 'pd' },
  { type: 'khronos', id: 'SheenChair', name: 'Sheen chair', license: 'cc0' },
  {
    type: 'url',
    id: 'https://example.com/lamp.glb',
    name: 'Lamp',
    authors: 'Sam',
    license: 'other',
    licenseLabel: 'Studio licence',
    licenseUrl: 'https://example.com/licence',
    url: 'https://example.com/lamp',
  },
] as const;

const pieceJson = (source: (typeof sources)[number], i: number) =>
  JSON.stringify({
    kind: `my_p${i}_aaaa`,
    name: source.name,
    w: 1,
    d: 1,
    h: 1,
    model: { id: `m_${i}`, ext: 'glb', bytes: 12 },
    source,
    at: 1,
  });

describe('backup bundle with pieces from other libraries', () => {
  it('restores each piece file byte for byte, source included', async () => {
    const resources = sources.map((s, i) =>
      resource(`my_p${i}_aaaa`, 'piece', s.name, Buffer.from(pieceJson(s, i)), 'application/json'),
    );
    const zip = await bundleZip({ resources });
    const src = memorySource(zip);
    const { bundle, files } = readBundle(src);
    expect(bundle.notes).toEqual([]);
    expect(bundle.resources).toHaveLength(sources.length);
    bundle.resources.forEach((r, i) => {
      const bytes = Buffer.from(readZipEntry(src, files.get(r.hash)!));
      expect(bytes.equals(Buffer.from(pieceJson(sources[i], i)))).toBe(true);
      expect(cleanPiece(JSON.parse(bytes.toString('utf8')))?.source).toEqual(sources[i]);
    });
  });
});
