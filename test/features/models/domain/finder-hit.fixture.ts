import type { ModelStats } from '@/features/models/domain/model-finder.model';
import type { ModelAttribution, SearchHit } from '@/features/models/domain/model-library.model';
import type { ModelHit } from '@/features/models/domain/model-source.model';

export const UID = 'a'.repeat(32);

export function makeHit(over: Partial<SearchHit> = {}): SearchHit {
  return {
    uid: UID,
    name: 'Sofa',
    author: 'Ann',
    authorUrl: 'https://sketchfab.com/ann',
    license: { slug: 'cc0', label: 'CC0 Public Domain' },
    faces: 8000,
    glbBytes: 4_000_000,
    thumb: 'https://media.sketchfab.com/t.jpg',
    url: `https://sketchfab.com/3d-models/sofa-${UID}`,
    tags: [],
    likes: 10,
    views: 100,
    published: '2024-01-01T00:00:00Z',
    textures: 3,
    textureMax: 1024,
    ...over,
  };
}

/** A hit of any library (`source` and `uid` say which), scored by the use case. */
export function makeModelHit(over: Partial<ModelHit> = {}): ModelHit {
  const { source = 'polyhaven', uid = 'chair_01' } = over;
  return {
    source,
    uid,
    name: 'Chair',
    author: 'Ann',
    authorUrl: '',
    license: { slug: 'cc0', label: 'CC0 1.0' },
    faces: 8000,
    glbBytes: 4_000_000,
    thumb: '',
    url: `https://example.com/${source}/${uid}`,
    tags: [],
    likes: 10,
    views: 100,
    published: '2024-01-01',
    textures: 3,
    textureMax: 1024,
    ...over,
  };
}

export function makeAttribution(over: Partial<ModelAttribution> = {}): ModelAttribution {
  return {
    source: 'sketchfab',
    uid: UID,
    name: 'Sofa',
    author: 'Ann',
    authorUrl: 'https://sketchfab.com/ann',
    license: 'cc0',
    licenseLabel: 'CC0 1.0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    sourceUrl: `https://sketchfab.com/3d-models/sofa-${UID}`,
    line: '"Sofa" by Ann is dedicated to the public domain (CC0 1.0).',
    ...over,
  };
}

export function makeStats(over: Partial<ModelStats> = {}): ModelStats {
  return {
    triangles: 1000,
    farTriangles: null,
    drawCalls: 3,
    materials: 1,
    textures: 1,
    textureBytes: 1_000_000,
    textureMax: 512,
    fileBytes: 500_000,
    ...over,
  };
}
