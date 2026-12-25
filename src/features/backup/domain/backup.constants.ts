import { MAX_RESOURCE_BYTES } from '@/features/models/domain/resources.constants';

/** Bundle format version written to `manifest.json`. A bundle with a higher one was made by a newer Doshy and is refused. */
export const BUNDLE_FORMAT = 1;

/** The most a bundle may weigh, exported or imported (the zip is written without zip64). */
export const MAX_BUNDLE_BYTES = 1536 * 1024 * 1024;

/** Zip bomb guards for an imported bundle. */
export const MAX_ENTRIES = 20_000;
/** A JSON document of the bundle (plans.json can hold every plan with its saved versions). */
export const MAX_DOC_BYTES = 256 * 1024 * 1024;
export const MAX_ENTRY_BYTES = Math.max(MAX_DOC_BYTES, MAX_RESOURCE_BYTES);
export const MAX_UNPACKED_BYTES = 2 * MAX_BUNDLE_BYTES;
/** A compressed entry that expands more than this many times (and is not tiny) is refused. */
export const MAX_RATIO = 200;

/** Saved versions ("Save version now") exported per plan, newest first. The automatic history is left out. */
export const MAX_VERSIONS_PER_PLAN = 10;

/** How long an uploaded bundle waits for the person to press Apply. */
export const STAGE_TTL_MS = 30 * 60 * 1000;

/** The files of a bundle. */
export const FILES = {
  readme: 'README.txt',
  manifest: 'manifest.json',
  plans: 'plans.json',
  dashboards: 'dashboards.json',
  mobile: 'mobile-dashboards.json',
  settings: 'settings.json',
  resourcesIndex: 'resources/index.json',
  resourcesCsv: 'resources.csv',
} as const;

/** `resources/<sha256 hex>` */
export const RESOURCE_PATH = /^resources\/([0-9a-f]{64})$/;
export const HASH_RE = /^[0-9a-f]{64}$/;
export const STAGE_ID_RE = /^[0-9a-f]{32}$/;

export const ZIP_TYPES = [
  'application/zip',
  'application/x-zip-compressed',
  'application/octet-stream',
] as const;
