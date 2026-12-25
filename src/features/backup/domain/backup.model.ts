import type { MobileConfig } from '@/features/mobile/domain/mobile-dashboard.model';

/** What a bundle can carry. `pieces` and `models` are `resources` of kind piece and model; `pictures` are the other kinds (plan pictures, city models, floor textures, lighting pictures). */
export const BACKUP_PARTS = [
  'plans',
  'pieces',
  'models',
  'pictures',
  'mobile',
  'preferences',
] as const;
export type BackupPart = (typeof BACKUP_PARTS)[number];

/** The resource kinds of each resource part. */
export const PART_KINDS = {
  pieces: ['piece'],
  models: ['model'],
  pictures: ['image', 'city', 'floor-photo', 'hdri', 'material'],
} as const satisfies Record<string, readonly string[]>;
export type ResourcePart = keyof typeof PART_KINDS;

export type ImportMode = 'add' | 'replace';

// ---- the browser's view (what the routes answer) ---------------------------------------------------------------------------------------

export type PartEstimate = { count: number; bytes: number };

/** What each part would add to the zip right now, and the biggest zip allowed. A part that does not exist yet is `{ count: 0, bytes: 0 }`. */
export type BackupEstimate = {
  parts: Record<BackupPart, PartEstimate>;
  /** the bundle's fixed files (manifest, README, index): always there */
  baseBytes: number;
  limit: number;
};

export type PlanPreview = {
  name: string;
  /** saved versions in the bundle */
  versions: number;
  /** a plan with this name is already here: "Add" imports it under `addedAs`, "Replace" overwrites that plan */
  exists: boolean;
  addedAs: string;
  home: boolean;
  /** custom pieces (`my_...`) the plan uses that neither the bundle nor this Doshy has */
  missingPieces: string[];
};

export type ResourceGroupPreview = {
  total: number;
  /** not here yet */
  added: number;
  /** same id and same file already here */
  present: number;
  /** same id, another file: "Add" keeps this Doshy's, "Replace" overwrites */
  differs: number;
  /** refused before anything is written (wrong type for its kind, too big, not a 3D model) */
  skipped: number;
  /** bytes of files this Doshy does not hold yet */
  newBytes: number;
  /** names of the ones that would be added (at most 100) */
  names: string[];
};

export type MobilePreview = { name: string; exists: boolean; addedAs: string };

export type PreferencesPreview = {
  /** keys that are not set here and would be filled */
  fresh: string[];
  /** keys already set here: kept by "Add", overwritten by "Replace" */
  set: string[];
};

export type BackupPreview = {
  /** the uploaded bundle waits under this id until it is applied or discarded */
  stageId: string;
  bytes: number;
  format: number;
  appVersion: string;
  createdAt: string;
  includes: BackupPart[];
  plans: PlanPreview[];
  resources: Record<ResourcePart, ResourceGroupPreview>;
  mobile: MobilePreview[];
  preferences: PreferencesPreview;
  /** custom models the bundle's pieces use that neither the bundle nor this Doshy has */
  missingModels: string[];
  /** things the bundle holds that are never imported (connections, guest links, secrets, unknown files) */
  ignored: string[];
  /** reasons Apply would be refused (no room for the plans or the files) */
  blockers: string[];
  room: { needed: number; free: number };
};

export type BackupResult = {
  mode: ImportMode;
  plans: { added: string[]; replaced: string[] };
  resources: { added: number; replaced: number; kept: number; skipped: number };
  mobile: { added: string[]; replaced: string[] };
  preferences: { applied: number; kept: number };
  /** the home plan changed (only "Replace" does that) */
  homeChanged: boolean;
};

// ---- the bundle (validated documents) --------------------------------------------------------------------------------------------------

export type Manifest = {
  app: 'doshy';
  format: number;
  appVersion: string;
  createdAt: string;
  include: BackupPart[];
  counts: Record<string, number>;
};

/** The identity of a plan (a row of `dashboards`; the UI says plan). `id` is the id in the database it came from: only used to join the other files. */
export type BundleDashboard = {
  id: number;
  name: string;
  icon: string;
  color: string;
  description: string;
  home: boolean;
  sort: number;
  /** base64 WebP, or null */
  thumb: string | null;
};

export type BundleVersion = {
  label: string;
  format: number;
  savedAt: number;
  plan: Record<string, unknown>;
};

/** The documents of one plan: its working plan, the view settings (`housey-plan.<id>`) and its saved versions. */
export type BundlePlan = {
  dashboardId: number;
  format: number;
  rev: number;
  updatedAt: number;
  plan: Record<string, unknown> | null;
  view: unknown;
  versions: BundleVersion[];
};

export type BundleMobile = {
  id: number;
  name: string;
  icon: string;
  columns: 1 | 2 | 3 | 4;
  /** the id of the plan in the bundle (`BundleDashboard.id`), or null */
  planId: number | null;
  config: MobileConfig;
  sort: number;
};

export type BundleResource = {
  id: string;
  kind: string;
  name: string;
  mime: string;
  hash: string;
  size: number;
  meta: Record<string, unknown>;
  createdAt: number;
};

export type Bundle = {
  manifest: Manifest;
  dashboards: BundleDashboard[];
  plans: BundlePlan[];
  mobile: BundleMobile[];
  settings: Record<string, unknown>;
  resources: BundleResource[];
  /** what was left out and why (files that are not part of the format, listed files that are missing): shown as "ignored" */
  notes: string[];
};
