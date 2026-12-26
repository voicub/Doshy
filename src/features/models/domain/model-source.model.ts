import type { HomeFilterId, LicenseChoice } from './model-finder.model';
import type { ErrorCode, LicenseSlug } from './model-library.model';

/**
 * The model finder is provider based: every library the owner can search (Sketchfab, Poly Haven, ...) is one `IModelSource`
 * (`model.source.interface.ts`), found through the registry. These are the shared shapes of a search and of a hit. Pure data.
 * Which libraries exist and why: docs/model-sources.md.
 */

/**
 * `url` is "From a link" (a direct file or a page of one of the other libraries) and `file` is "From my computer" (a file the owner picks or drops); neither is
 * ever part of a merged search.
 */
export type ModelSourceId =
  'sketchfab' | 'polyhaven' | 'polypizza' | 'smithsonian' | 'nasa' | 'khronos' | 'url' | 'file';

/** A library the finder can search (every source but "From a link" and "From my computer"). */
export type SearchSourceId = Exclude<ModelSourceId, 'url' | 'file'>;

/** What the finder's source chip says: every searchable library at once, or one. */
export type SourceChoice = 'all' | SearchSourceId;

/** One model in a result list, whichever library it came from. `uid` is unique within its `source` (the Sketchfab uid, the Poly Haven slug, ...). */
export type ModelHit = {
  source: ModelSourceId;
  uid: string;
  name: string;
  author: string;
  /** https link to the author's page, or the empty text. */
  authorUrl: string;
  license: { slug: LicenseSlug; label: string };
  /** Triangles when the library says, else null (the score then gives the fact half its weight). */
  faces: number | null;
  /** Size of the file the import would download, when known. */
  glbBytes: number | null;
  /** A picture to show. For every library but Sketchfab this is already a path on this server (`/api/models/thumb?...`), never the library's own address. Empty text when there is none. */
  thumb: string;
  /** The model's page at its library (https). */
  url: string;
  tags: string[];
  /** Likes or downloads when the library counts them, else null. */
  likes: number | null;
  views: number | null;
  /** `YYYY-MM-DD` or empty. */
  published: string;
  textures: number | null;
  textureMax: number | null;
  /** The real size in metres (width, depth, height) when the library says (Poly Haven). */
  sizeM?: [number, number, number];
  /** Over the triangle ceiling but kept because its library only has big models (the Smithsonian): the card says the optimiser will shrink it. */
  large?: true;
  /** Quality score 0 to 100 (`qualityScore`), set by the search. */
  score?: number;
};

/** What a source is asked, already validated. `text` is the typed words only (empty when just a chip is chosen: the source then maps `filter` to its own categories or terms, `model-source-filters.utils.ts`). */
export type SourceQuery = {
  text: string;
  filter?: HomeFilterId;
  license: LicenseChoice;
  /** Triangle ceiling; a source that cannot filter on it drops the hits it knows are over it and keeps the unknown ones. */
  maxTriangles: number;
  /** "Standard PBR materials only": only Sketchfab can enforce it; the others ignore it. */
  pbr: boolean;
  /** The source's own page link from an earlier page (opaque to everyone but the source). */
  cursor?: string;
};

/** One page of one source. `hidden` counts results left out because their only format cannot be imported (FBX, OBJ, STL, USDZ, Draco-only). */
export type SourcePage = { hits: ModelHit[]; next: string | null; hidden: number };

/** What happened to one source in a (possibly merged) search, so the screen can say "Poly Pizza did not answer" next to the results of the others. */
export type SourceReport = {
  id: ModelSourceId;
  count: number;
  hidden: number;
  /** More pages exist for this source. */
  more: boolean;
  /** Results left out because they are over the triangle ceiling (absent when none). */
  heavy?: number;
  error?: { code: ErrorCode; message: string };
};

/** The reply of `GET /api/models/search?scope=home` (a superset of the older Sketchfab-only reply, so older callers keep working). */
export type ModelSearchPage = {
  hits: ModelHit[];
  /** Cursor for the next page of the same search (a merged search packs the cursors of every source that has more), or null. */
  next: string | null;
  /** The searched sources can download on this server (for Sketchfab: its token is set; a merged search: at least one can). */
  canDownload: boolean;
  /** One entry per source asked. */
  sources: SourceReport[];
};

/** Which sources this server can use right now; part of `GET /api/models/status`. Never a key, only whether it is set. */
export type SourceStatus = { id: ModelSourceId; ready: boolean };

/** The credit fields a "From a link" import asks the owner for. `confirmed` is the "I may use this file" box. */
export type LinkCredit = {
  name: string;
  author: string;
  authorUrl: string;
  license: LicenseSlug;
  /** Free text for `license: 'other'` ("Standard Royalty Free", "my own work"). */
  licenseLabel: string;
  confirmed: boolean;
};

/** The credit fields of a "From my computer" import: the link fields plus the page the file came from (optional). The licence defaults to "My own file" (`other` with that label). */
export type FileCredit = LinkCredit & { sourceUrl: string };

/** What the finder asks the server to download: a hit of a library, or a link with its credit. */
export type DownloadRequest =
  { source: SearchSourceId; uid: string } | { source: 'url'; url: string; credit: LinkCredit };

/** The static facts about a source, for the chips, the badges, the key how-to and the credit wording. Same table on the server and in the browser (`model-source-info.utils.ts`). */
export type SourceInfo = {
  id: ModelSourceId;
  /** The chip and badge text. */
  label: string;
  /** One line under the chips when this source is chosen. */
  blurb: string;
  needsKey: boolean;
  /** Licences this source can give (the others are never shown). */
  licenses: readonly LicenseSlug[];
  /** The credit its terms ask for wherever its models are used (shown only while that source is in view). Null: none required. */
  credit: { text: string; linkText: string; url: string } | null;
  /** How to get and where to put the key (sources that need one). */
  key?: {
    getUrl: string;
    getLabel: string;
    env: string;
    addonOption: string;
    steps: readonly string[];
  };
  /** The source's terms or licence page this app follows. */
  terms: string;
};
