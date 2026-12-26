import { glbReport, gltfZipToGlb, readZip, stripGlb, validateGlb } from './glb.utils';
import { bad } from './model-library.errors';
import type { ImportOk, LicenseSlug, ModelAttribution } from './model-library.model';
import { attributionLine, LICENSE_LABELS, LICENSE_URLS } from './model-license.utils';
import type { ModelSourceId } from './model-source.model';

/** What an import knows about where a model came from (the source fills it; `buildImport` turns it into the attribution). */
export type ImportMeta = {
  source: ModelSourceId;
  /** The id the model has at its library (what `IModelSource.download` was given). */
  uid: string;
  name: string;
  author: string;
  authorUrl: string;
  license: LicenseSlug;
  /** The licence as the library wrote it ("CC BY 3.0"); the standard label when absent. */
  licenseLabel?: string;
  /** The licence text link; the standard one when absent (`other` has none). */
  licenseUrl?: string;
  sourceUrl: string;
  /** The library's name for the closing "Provided by" words of the credit line. */
  via: string;
};

/** Every download of every library is capped at this many bytes before anything is unpacked. */
export const MAX_SOURCE_DOWNLOAD = 100 * 1024 * 1024;

/** A .gltf file starts (after spaces or a byte order mark) with an opening brace. */
function isJson(b: Uint8Array): boolean {
  const first = b.findIndex((c) => ![0x20, 0x0a, 0x0d, 0x09, 0xef, 0xbb, 0xbf].includes(c));
  return first >= 0 && b[first] === 0x7b;
}

/**
 * Raw downloaded bytes of a library (a binary glTF, a .gltf with everything embedded, or a zip of a .gltf with its files) to the cleaned, validated
 * single .glb the import form takes, with its attribution and report. The type is read from the bytes, never from the name or content type the
 * server claimed. Anything else (an FBX, an OBJ, a page of HTML) is refused as `invalid_model`. Throws `ModelError`.
 */
export function buildImport(raw: Uint8Array, meta: ImportMeta): ImportOk {
  let whole: Uint8Array;
  const glbMagic =
    raw.length > 12 && raw[0] === 0x67 && raw[1] === 0x6c && raw[2] === 0x54 && raw[3] === 0x46;
  const zipMagic = raw.length > 4 && raw[0] === 0x50 && raw[1] === 0x4b;
  if (glbMagic) whole = raw;
  else if (zipMagic) whole = gltfZipToGlb(readZip(raw));
  else if (isJson(raw)) whole = gltfZipToGlb(new Map([['model.gltf', raw]]));
  else throw bad('This file is not a .glb, a .gltf or a zip of one, so it cannot be used here.');
  const { json } = validateGlb(whole);
  const glb = stripGlb(whole);
  const base = {
    source: meta.source,
    uid: meta.uid,
    name: meta.name,
    author: meta.author,
    authorUrl: meta.authorUrl,
    license: meta.license,
    licenseLabel: meta.licenseLabel || LICENSE_LABELS[meta.license],
    licenseUrl: meta.licenseUrl ?? LICENSE_URLS[meta.license],
    sourceUrl: meta.sourceUrl,
  };
  const attribution: ModelAttribution = {
    ...base,
    line: attributionLine({ ...base, via: meta.via }),
  };
  const report = glbReport(json, glb.length);
  return {
    glb,
    attribution,
    report,
    header: Buffer.from(JSON.stringify({ attribution, report }), 'utf8').toString('base64'),
  };
}
