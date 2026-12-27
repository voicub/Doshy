import type { Tier } from '@/core/lib/quality.store';
import type { ImportReport, LicenseSlug, ModelAttribution } from './model-library.model';
import type {
  DownloadRequest,
  FileCredit,
  ModelSearchPage,
  ModelSourceId,
  SourceChoice,
  SourceStatus,
} from './model-source.model';

/**
 * Shared types of the furniture and architecture model finder (search by quick filter, import, budgets). Pure data: the pieces that
 * use them are listed in docs/models.md.
 */

/** The quick filters of the finder (what the owner taps first); `src/features/models/domain/home-model-filters.utils.ts` maps each to a Sketchfab category and search words. */
export type HomeFilterId =
  | 'doors'
  | 'windows'
  | 'sofas'
  | 'beds'
  | 'tables'
  | 'chairs'
  | 'kitchen'
  | 'lamps'
  | 'stairs'
  | 'plants'
  | 'curtains';

/** Which licences the finder shows: every usable one (CC0, CC BY, CC BY-SA), only CC0, or CC0 and CC BY (no share-alike). */
export type LicenseChoice = 'all' | 'cc0' | 'cc0-by';

/** What one finder search asks the server (`GET /api/models/search?scope=home&...`). */
export type FinderQuery = {
  /** Which library: one chip, or `all` (the finder dialog starts on `all`; a request without `source` is Sketchfab, as before the finder had chips). */
  source: SourceChoice;
  q: string;
  filter?: HomeFilterId;
  license: LicenseChoice;
  /** Upper triangle limit Sketchfab applies (`max_face_count`). */
  maxTriangles: number;
  /** Only models with the standard metalness PBR materials (`pbr_type=metalness`). */
  pbr: boolean;
  cursor?: string;
};

/** A downloaded, validated and cleaned model straight from the server, before it is optimised. */
export type FinderDownload = {
  buf: ArrayBuffer;
  attribution: ModelAttribution;
  report: ImportReport;
};

/** The browser's view of the model library routes for the finder (the cars have their own: `ICarImportClient`). */
export interface IModelFinderClient {
  search(query: FinderQuery, signal?: AbortSignal): Promise<ModelSearchPage>;
  download(request: DownloadRequest, signal?: AbortSignal): Promise<FinderDownload>;
  /** Sends a file from this computer (a .glb, a .gltf, or a zip, as one blob) with its credit to be checked and cleaned like any download (`POST /api/models/file`). */
  upload(file: Blob, credit: FileCredit, signal?: AbortSignal): Promise<FinderDownload>;
  /** Which libraries this server can use right now (keys set or not; never the keys). */
  status(signal?: AbortSignal): Promise<SourceStatus[]>;
}

/** What a stored .glb costs the renderer, read from its own header (no three.js, see `glb-stats.utils.ts`). Texture bytes are GPU memory: width x height x 4 x 4/3 (mipmaps) per picture. */
export type ModelStats = {
  /** Triangles drawn at full detail (a file with "near" and "far" groups counts only "near"). */
  triangles: number;
  /** Triangles of the "far" group, null when the file has no levels of detail. */
  farTriangles: number | null;
  /** Mesh primitives at full detail: one draw call each per pass. */
  drawCalls: number;
  materials: number;
  textures: number;
  textureBytes: number;
  /** Longest side in pixels of the biggest picture (0 when no picture could be measured). */
  textureMax: number;
  fileBytes: number;
};

/** Per quality tier: what a plan's models may cost and how the models are loaded. All numbers in `src/features/models/domain/model-budget.utils.ts`. */
export type ModelTierBudget = {
  /** Triangles of all placed models together (a model counts once per placed copy). */
  triangles: number;
  /** GPU texture bytes of all different models together (copies share textures). */
  textureBytes: number;
  /** Biggest texture side a model keeps when it is loaded at this tier. */
  texturePx: number;
  /** Eco and Light draw the "far" level of detail when the file has one. */
  far: boolean;
};

export type ModelTier = Tier;

/** One entry of the plan's model budget meter. */
export type BudgetLine = { id: string; name: string; copies: number; stats: ModelStats | null };

export type BudgetLevel = 'ok' | 'near' | 'over';

/** The meter's answer: totals, the tier's limits and plain sentences for what is too much. */
export type PlanBudget = {
  triangles: number;
  textureBytes: number;
  models: number;
  /** Models of the plan whose cost could not be read (the file is not on this device). */
  unmeasured: number;
  limits: ModelTierBudget;
  level: BudgetLevel;
  warnings: string[];
};

/** One credit of the plan: who made a model, the licence and where it came from. Built from `ModelAttribution` fields kept on the piece. */
export type ModelCredit = {
  source: ModelSourceId;
  uid: string;
  name: string;
  author: string;
  authorUrl: string;
  license: LicenseSlug;
  licenseLabel: string;
  licenseUrl: string;
  sourceUrl: string;
};

/** How much detail an import keeps: Tiny (256 px pictures, about 3k triangles), Light (512 px, about 4k), Standard (1024 px, 12k) or High (2048 px, 30k). The numbers are `IMPORT_PRESETS` in `model-budget.utils.ts`. */
export type ImportDetail = 'tiny' | 'light' | 'standard' | 'high';

/** What the finder hands over once a model is downloaded and optimised: an optimised single .glb ready for the import form, its credit and what the optimiser did. */
export type PickedModel = {
  glb: ArrayBuffer;
  attribution: ModelAttribution;
  /** What the file cost before and after the optimiser. */
  before: ModelStats;
  after: ModelStats;
};
