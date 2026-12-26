import type { HomeFilterId, LicenseChoice } from './model-finder.model';
import type { ModelSourceId } from './model-source.model';

/** `pd` is public domain (NASA), `other` is a licence the owner typed for a file from a link. Sketchfab only ever gives the first three (`SLUGS`). */
export type LicenseSlug = 'cc0' | 'by' | 'by-sa' | 'pd' | 'other';

export type SearchHit = {
  uid: string;
  name: string;
  author: string;
  authorUrl: string;
  license: { slug: LicenseSlug; label: string };
  faces: number;
  glbBytes: number | null;
  thumb: string;
  url: string;
  tags: string[];
  likes: number;
  views: number;
  published: string;
  textures: number | null;
  textureMax: number | null;
  /** Quality score 0 to 100, set by the finder search (`scope=home`) only. */
  score?: number;
};

export type SearchPage = { hits: SearchHit[]; next: string | null; canDownload: boolean };

export type ModelAttribution = {
  source: ModelSourceId;
  uid: string;
  name: string;
  author: string;
  authorUrl: string;
  license: LicenseSlug;
  licenseLabel: string;
  licenseUrl: string;
  sourceUrl: string;
  line: string;
};

export type ImportReport = {
  triangles: number;
  materials: number;
  textures: number;
  bytes: number;
};

export type ErrorCode =
  | 'needs_token'
  | 'needs_key'
  | 'bad_request'
  | 'rate_limited'
  | 'not_allowed'
  | 'too_big'
  | 'invalid_model'
  | 'no_match'
  | 'upstream'
  | 'offline';

/** What every /api/models route answers a refusal with. */
export type ApiError = { error: { code: ErrorCode; message: string; steps?: string[] } };

/** A refusal with the HTTP status the route replies it with. */
export type Failure = ApiError & { status: number };

export type SearchParams = {
  q: string;
  cursor?: string;
  heavy?: boolean;
  anyCategory?: boolean;
  /** `home` is the furniture and architecture finder; absent or `cars` is the car search. The fields below apply to `home` only. */
  scope?: 'cars' | 'home';
  filter?: HomeFilterId;
  license?: LicenseChoice;
  maxTriangles?: number;
  pbr?: boolean;
};

/** A downloaded, validated and cleaned model, with its attribution (`header` is the same as base64 JSON, for the `x-housey-model` header). */
export type ImportOk = {
  glb: Uint8Array;
  attribution: ModelAttribution;
  report: ImportReport;
  header: string;
};

export type AutoOptions = { heavy?: boolean; skip?: string[] };

export type AutoMeta = {
  attribution: ModelAttribution;
  report: ImportReport;
  pick: { uid: string; score: number; heavy: boolean };
  alternatives: {
    uid: string;
    name: string;
    author: string;
    license: { slug: LicenseSlug; label: string };
    faces: number;
    thumb?: string;
    url: string;
    score: number;
  }[];
};

export type AutoOk = { glb: Uint8Array; header: string; meta: AutoMeta };
