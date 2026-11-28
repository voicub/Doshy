import type {
  ImportOk,
  ModelAttribution,
  SearchHit,
} from '@/features/models/domain/model-library.model';
import {
  LICENSE_LABELS,
  LICENSE_URLS,
  attributionLine,
} from '@/features/models/domain/model-license.utils';

/** What a download of `hit` answers: a three byte "model" with its attribution. */
export function makeImportOk(hit: SearchHit): ImportOk {
  const base = {
    source: 'sketchfab' as const,
    uid: hit.uid,
    name: hit.name,
    author: hit.author,
    authorUrl: hit.authorUrl,
    license: hit.license.slug,
    licenseLabel: LICENSE_LABELS[hit.license.slug],
    licenseUrl: LICENSE_URLS[hit.license.slug],
    sourceUrl: hit.url,
  };
  const attribution: ModelAttribution = { ...base, line: attributionLine(base) };
  const report = { triangles: 1, materials: 1, textures: 0, bytes: 3 };
  return {
    glb: new Uint8Array([1, 2, 3]),
    attribution,
    report,
    header: Buffer.from(JSON.stringify({ attribution, report })).toString('base64'),
  };
}
