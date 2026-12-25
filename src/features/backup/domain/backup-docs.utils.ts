import { isRecord } from '@/core/utils/guards.utils';
import { HttpError } from '@/core/services/http/http.errors';
import { cleanText } from '@/core/services/db/text.utils';
import {
  cleanMobileConfig,
  cleanColumns,
  cleanMobileIcon,
  cleanMobileName,
} from '@/features/mobile/domain/mobile-dashboard.model';
import { ID_RE, MAX_META_BYTES } from '@/features/models/domain/resources.constants';
import {
  COLOR_RE,
  ICON_RE,
  MAX_DESCRIPTION,
  MAX_NAME,
} from '@/features/plans/domain/plan-identity.utils';
import { MAX_DASHBOARDS } from '@/features/plans/domain/plans.constants';
import { MAX_PLAN_BYTES } from '@/features/plans/domain/plan-doc.utils';
import {
  BACKUP_PARTS,
  type BackupPart,
  type BundleDashboard,
  type BundleMobile,
  type BundlePlan,
  type BundleResource,
  type BundleVersion,
  type Manifest,
} from './backup.model';
import { BUNDLE_FORMAT, HASH_RE, MAX_ENTRIES } from './backup.constants';

/**
 * The hand written validators of the bundle's JSON files. They take the text of one file and return clean typed data or refuse with a plain
 * message naming the file (HttpError 400 `bad_bundle`). Fields that only matter to a newer Doshy are ignored; a field of the wrong shape is refused.
 */

const bad = (file: string, why: string) =>
  new HttpError(400, 'bad_bundle', `${file} is not a valid Doshy bundle file: ${why}.`);

function parse(file: string, text: string): Record<string, unknown> {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    throw bad(file, 'it is not JSON');
  }
  if (!isRecord(v)) throw bad(file, 'it is not an object');
  return v;
}

const int = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max;
const list = (file: string, v: unknown, key: string, max: number): unknown[] => {
  if (!Array.isArray(v)) throw bad(file, `"${key}" must be a list`);
  if (v.length > max) throw bad(file, `"${key}" has too many entries`);
  return v;
};
const text = (v: unknown, max: number, fallback = '') => cleanText(v, max, fallback);

export function parseManifest(file: string, raw: string): Manifest {
  const m = parse(file, raw);
  if (m.app !== 'doshy') throw bad(file, 'this is not a Doshy bundle');
  if (!int(m.format, 1, 1_000_000)) throw bad(file, 'the format version is missing');
  if (m.format > BUNDLE_FORMAT)
    throw new HttpError(
      400,
      'newer_bundle',
      'That bundle was made by a newer version of Doshy. Update this Doshy first.',
    );
  const include = Array.isArray(m.include)
    ? m.include.filter((p): p is BackupPart => BACKUP_PARTS.some((k) => k === p))
    : [];
  const counts: Record<string, number> = {};
  if (isRecord(m.counts))
    for (const [k, n] of Object.entries(m.counts)) if (int(n, 0, 1e9)) counts[k.slice(0, 40)] = n;
  return {
    app: 'doshy',
    format: m.format,
    appVersion: text(m.appVersion, 40, 'unknown'),
    createdAt: text(m.createdAt, 40, ''),
    include,
    counts,
  };
}

export function parseDashboards(file: string, raw: string): BundleDashboard[] {
  const rows = list(file, parse(file, raw).dashboards, 'dashboards', MAX_DASHBOARDS * 2);
  const seen = new Set<number>();
  return rows.map((r) => {
    if (!isRecord(r) || !int(r.id, 1, 2_000_000_000)) throw bad(file, 'a plan has no id');
    if (seen.has(r.id)) throw bad(file, 'a plan id is listed twice');
    seen.add(r.id);
    const name = text(r.name, MAX_NAME);
    if (!name) throw bad(file, 'a plan has no name');
    const thumb = typeof r.thumb === 'string' && r.thumb.length < 140_000 ? r.thumb : null;
    return {
      id: r.id,
      name,
      icon: typeof r.icon === 'string' && ICON_RE.test(r.icon) ? r.icon : '',
      color: typeof r.color === 'string' && COLOR_RE.test(r.color) ? r.color.toLowerCase() : '',
      description: text(r.description, MAX_DESCRIPTION),
      home: r.home === true,
      sort: int(r.sort, 0, 1_000_000) ? r.sort : 0,
      thumb,
    };
  });
}

/** A plan document: the four lists the server asks of any plan, and small enough to keep. */
function planOf(file: string, v: unknown): Record<string, unknown> {
  if (!isRecord(v) || !['walls', 'openings', 'rooms', 'items'].every((k) => Array.isArray(v[k])))
    throw bad(file, 'a plan is not a plan Doshy can keep');
  return v;
}

export function parsePlans(file: string, raw: string): BundlePlan[] {
  const rows = list(file, parse(file, raw).plans, 'plans', MAX_DASHBOARDS * 2);
  return rows.map((r) => {
    if (!isRecord(r) || !int(r.dashboardId, 1, 2_000_000_000))
      throw bad(file, 'a plan has no dashboardId');
    const versions = Array.isArray(r.versions) ? r.versions.slice(0, 100) : [];
    const plan = r.plan === null || r.plan === undefined ? null : planOf(file, r.plan);
    if (plan && Buffer.byteLength(JSON.stringify(plan)) > MAX_PLAN_BYTES)
      throw bad(file, 'a plan is larger than the 5 MB Doshy keeps');
    return {
      dashboardId: r.dashboardId,
      format: int(r.format, 0, 1_000_000) ? r.format : 0,
      rev: int(r.rev, 0, 1e9) ? r.rev : 1,
      updatedAt: int(r.updatedAt, 0, 1e15) ? r.updatedAt : 0,
      plan,
      view: r.view === undefined ? null : r.view,
      versions: versions.map((v): BundleVersion => {
        if (!isRecord(v)) throw bad(file, 'a saved version is not an object');
        return {
          label: text(v.label, 60, 'Saved version'),
          format: int(v.format, 0, 1_000_000) ? v.format : 0,
          savedAt: int(v.savedAt, 0, 1e15) ? v.savedAt : 0,
          plan: planOf(file, v.plan),
        };
      }),
    };
  });
}

export function parseMobile(file: string, raw: string): BundleMobile[] {
  const rows = list(file, parse(file, raw).mobileDashboards, 'mobileDashboards', 100);
  const seen = new Set<number>();
  return rows.map((r) => {
    if (!isRecord(r) || !int(r.id, 1, 2_000_000_000))
      throw bad(file, 'a mobile dashboard has no id');
    if (seen.has(r.id)) throw bad(file, 'a mobile dashboard id is listed twice');
    seen.add(r.id);
    const name = cleanMobileName(r.name);
    if (!name) throw bad(file, 'a mobile dashboard has no name');
    const icon = cleanMobileIcon(r.icon);
    return {
      id: r.id,
      name,
      icon,
      columns: cleanColumns(r.columns),
      planId: int(r.planId, 1, 2_000_000_000) ? r.planId : null,
      config: cleanMobileConfig(r.config, { name, icon }),
      sort: int(r.sort, 0, 1_000_000) ? r.sort : 0,
    };
  });
}

/** The settings as the bundle holds them. Which keys are kept is decided later (the whitelist), so unknown keys are only checked for their name. */
export function parseSettings(file: string, raw: string): Record<string, unknown> {
  const s = parse(file, raw).settings;
  if (!isRecord(s)) throw bad(file, '"settings" must be an object');
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(s)) if (/^[a-z0-9._-]{1,64}$/.test(k)) out[k] = v;
  return out;
}

export function parseResourcesIndex(file: string, raw: string): BundleResource[] {
  const rows = list(file, parse(file, raw).resources, 'resources', MAX_ENTRIES);
  const seen = new Set<string>();
  return rows.map((r) => {
    if (!isRecord(r) || typeof r.id !== 'string' || !ID_RE.test(r.id))
      throw bad(file, 'a resource has a bad id');
    if (seen.has(r.id)) throw bad(file, `the resource "${r.id}" is listed twice`);
    seen.add(r.id);
    if (typeof r.kind !== 'string' || !/^[a-z-]{1,24}$/.test(r.kind))
      throw bad(file, `"${r.id}" has a bad kind`);
    if (typeof r.hash !== 'string' || !HASH_RE.test(r.hash))
      throw bad(file, `"${r.id}" has a bad hash`);
    if (typeof r.mime !== 'string' || r.mime.length > 100)
      throw bad(file, `"${r.id}" has a bad type`);
    const meta = isRecord(r.meta) ? r.meta : {};
    if (Buffer.byteLength(JSON.stringify(meta)) > MAX_META_BYTES)
      throw bad(file, `"${r.id}" has too many details`);
    return {
      id: r.id,
      kind: r.kind,
      name: text(r.name, 120, r.id),
      mime: r.mime.split(';')[0].trim().toLowerCase(),
      hash: r.hash,
      size: int(r.size, 0, Number.MAX_SAFE_INTEGER) ? r.size : 0,
      meta,
      createdAt: int(r.createdAt, 0, 1e15) ? r.createdAt : 0,
    };
  });
}
