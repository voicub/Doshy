import type { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import type { DbScope, IDatabaseService } from '@/core/services/db/database.service.interface';
import type { ISettingsService } from '@/core/services/db/settings.service.interface';
import { tx } from '@/core/services/db/sql.utils';
import { HttpError } from '@/core/services/http/http.errors';
import type { BackupResult, BundleVersion } from '@/features/backup/domain/backup.model';
import type { ImportPlan, MobileDecision, PlanDecision, ResourceDecision } from '@/features/backup/domain/backup-merge.utils';
import type { MobilePatch } from '@/features/mobile/domain/mobile-dashboard-input.utils';
import type { IMobileDashboardsRepository } from '@/features/mobile/domain/mobile-dashboards.repository.interface';
import type { IResourcesRepository } from '@/features/models/domain/resources.repository.interface';
import type { IDashboardsRepository } from '@/features/plans/domain/dashboards.repository.interface';
import { checkPlan } from '@/features/plans/domain/plan-doc.utils';
import { planSettingsKey } from '@/features/plans/domain/plan-identity.utils';
import type { IPlansRepository } from '@/features/plans/domain/plans.repository.interface';

/** What an apply works through: the other features' repositories (so their rules hold for an import) and the settings service. */
export type ApplyDeps = {
  database: IDatabaseService;
  settings: ISettingsService;
  resources: IResourcesRepository;
  dashboards: IDashboardsRepository;
  plans: IPlansRepository;
  mobile: IMobileDashboardsRepository;
};

const MAX_SETTING_BYTES = 256 * 1024;

const sha256 = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');
const planInput = (plan: Record<string, unknown>, format: number) => ({ ...checkPlan(plan), format });

function applyResource(d: ApplyDeps, scope: DbScope, x: ResourceDecision, read: (hash: string) => Uint8Array, now: number) {
  const r = x.resource;
  const data = read(r.hash);
  if (sha256(data) !== r.hash)
    throw new HttpError(400, 'bad_bundle', `"${r.name}" does not match its checksum: the bundle is damaged.`);
  try {
    d.resources.put(scope, { id: r.id, kind: r.kind, name: r.name, mime: r.mime, meta: r.meta, data }, r.createdAt || now);
  } catch (e) {
    if (e instanceof HttpError) throw new HttpError(e.status, e.code, `"${r.name}": ${e.message}`);
    throw e;
  }
}

function thumbOf(d: ApplyDeps, scope: DbScope, id: number, b64: string | null) {
  if (!b64) return;
  try {
    d.dashboards.setThumb(scope, id, Buffer.from(b64, 'base64'));
  } catch (e) {
    if (!(e instanceof HttpError)) throw e; // a thumbnail is only a picture of the plan: a bad one is left out
  }
}

function viewOf(d: ApplyDeps, db: DatabaseSync, id: number, view: unknown, now: number) {
  if (!view || typeof view !== 'object' || Array.isArray(view)) return;
  if (Buffer.byteLength(JSON.stringify(view)) > MAX_SETTING_BYTES) return;
  d.settings.set(db, { [planSettingsKey(id)]: view }, now);
}

/** Saved versions of a plan: oldest first, so their order stays; `have` are the ones a replaced plan already holds (same label and size). */
function versionsOf(d: ApplyDeps, scope: DbScope, id: number, versions: BundleVersion[], now: number) {
  const have = new Set(d.plans.listVersions(scope, id).map((v) => `${v.label}|${v.bytes}`));
  for (const v of [...versions].reverse()) {
    const input = planInput(v.plan, v.format);
    const key = `${v.label}|${Buffer.byteLength(input.json)}`;
    if (have.has(key)) continue;
    have.add(key);
    d.plans.saveVersionOf(scope, id, input, v.label, v.savedAt || now);
  }
}

function applyPlan(d: ApplyDeps, scope: DbScope, db: DatabaseSync, x: PlanDecision, now: number): number {
  const { dashboard: dash, plan } = x;
  const first = plan?.plan ? planInput(plan.plan, plan.format) : null;
  let id: number;
  if (x.action === 'add') {
    id = d.dashboards.create(scope, { name: x.name, icon: dash.icon, color: dash.color, description: dash.description, plan: first, fromId: null }, now).id;
  } else {
    id = x.existingId as number;
    d.dashboards.patch(scope, id, { icon: dash.icon, color: dash.color, description: dash.description }, now);
    if (first) {
      const baseRev = d.plans.getPlanRev(scope, id) ?? 0;
      d.plans.putPlan(scope, id, { json: first.json, summary: first.summary, format: first.format, baseRev, overwrite: true }, now);
    }
  }
  thumbOf(d, scope, id, dash.thumb);
  if (plan) {
    viewOf(d, db, id, plan.view, now);
    versionsOf(d, scope, id, plan.versions, now);
  }
  return id;
}

function mobilePatch(x: MobileDecision, planId: number | null): MobilePatch {
  const { config, icon, columns } = x.mobile;
  return {
    icon,
    columns,
    ...(planId === null ? {} : { planId }),
    accent: config.accent,
    view: config.view,
    density: config.density,
    tabs: config.tabs,
    layout: config.layout,
    style: config.style,
    motion: config.motion,
    look: config.look ?? null,
  };
}

function applyMobile(d: ApplyDeps, scope: DbScope, x: MobileDecision, plans: ReadonlyMap<number, number>, now: number): void {
  const planId = x.mobile.planId === null ? null : (plans.get(x.mobile.planId) ?? null);
  const base = x.action === 'add' ? d.mobile.create(scope, { name: x.name, template: 'blank', planId, haConnection: null }, now) : d.mobile.get(scope, x.existingId as number);
  const out = d.mobile.put(scope, base.id, base.rev, mobilePatch(x, planId), now);
  if (!out.ok) throw new HttpError(409, 'conflict', 'A mobile dashboard changed while it was imported.');
}

/**
 * Writes an import plan: files, plans (with their view, thumbnail and saved versions), mobile dashboards, preferences, in one transaction. Synchronous on
 * purpose: the connection is shared, so nothing else may run between BEGIN and COMMIT. Any refusal rolls everything back.
 */
export function applyImportPlan(
  d: ApplyDeps,
  scope: DbScope,
  plan: ImportPlan,
  readFile: (hash: string) => Uint8Array,
  now: number,
): BackupResult {
  const db = d.database.open(scope);
  return tx(db, () => {
    const result: BackupResult = {
      mode: plan.mode,
      plans: { added: [], replaced: [] },
      resources: { added: 0, replaced: 0, kept: 0, skipped: 0 },
      mobile: { added: [], replaced: [] },
      preferences: { applied: 0, kept: plan.preferencesKept },
      homeChanged: false,
    };
    for (const x of plan.resources) {
      if (x.action === 'add' || x.action === 'replace') {
        applyResource(d, scope, x, readFile, now);
        result.resources[x.action === 'add' ? 'added' : 'replaced']++;
      } else result.resources[x.action === 'keep' ? 'kept' : 'skipped']++;
    }
    const before = plan.plans.length ? d.dashboards.defaultId(scope) : 0;
    const ids = new Map<number, number>();
    let home: number | null = null;
    for (const x of plan.plans) {
      const id = applyPlan(d, scope, db, x, now);
      ids.set(x.dashboard.id, id);
      (x.action === 'add' ? result.plans.added : result.plans.replaced).push(x.name);
      if (x.dashboard.home) home = id;
    }
    if (plan.mode === 'replace' && home !== null && home !== before) {
      d.dashboards.setDefault(scope, home);
      result.homeChanged = true;
    }
    for (const x of plan.mobile) {
      applyMobile(d, scope, x, ids, now);
      (x.action === 'add' ? result.mobile.added : result.mobile.replaced).push(x.name);
    }
    if (Object.keys(plan.preferences).length) {
      d.settings.set(db, plan.preferences, now);
      result.preferences.applied = Object.keys(plan.preferences).length;
    }
    return result;
  });
}

