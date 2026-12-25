import { inject, injectable } from 'inversify';
import type { DbScope, IDatabaseService } from '@/core/services/db/database.service.interface';
import { DB_TYPES } from '@/core/services/db/db.types';
import type { ISettingsService } from '@/core/services/db/settings.service.interface';
import { isRecord } from '@/core/utils/guards.utils';
import { MAX_VERSIONS_PER_PLAN } from '@/features/backup/domain/backup.constants';
import type {
  BackupPart,
  BackupResult,
  BundleDashboard,
  BundleMobile,
  BundlePlan,
  BundleResource,
} from '@/features/backup/domain/backup.model';
import type {
  IBackupRepository,
  LibrarySummary,
  Snapshot,
} from '@/features/backup/domain/backup.repository.interface';
import type { Existing, ImportPlan } from '@/features/backup/domain/backup-merge.utils';
import { cleanPreferences } from '@/features/backup/domain/backup-settings.utils';
import { MOBILE_TYPES } from '@/features/mobile/domain/mobile.types';
import type { IMobileDashboardsRepository } from '@/features/mobile/domain/mobile-dashboards.repository.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import type { IResourcesRepository } from '@/features/models/domain/resources.repository.interface';
import type { IDashboardsRepository } from '@/features/plans/domain/dashboards.repository.interface';
import { planSettingsKey } from '@/features/plans/domain/plan-identity.utils';
import { PLANS_TYPES } from '@/features/plans/domain/plans.types';
import type { IPlansRepository } from '@/features/plans/domain/plans.repository.interface';
import { applyImportPlan } from './backup-apply.service';

const asRecord = (json: string): Record<string, unknown> => {
  const v: unknown = JSON.parse(json);
  if (!isRecord(v)) throw new Error('a stored plan is not an object');
  return v;
};

/**
 * Reads the library for a bundle and writes an import, through the repositories of the plans, models and mobile features and the settings service:
 * their limits, names and file checks apply to an import exactly as to a normal save.
 */
@injectable()
export class BackupSqliteRepository implements IBackupRepository {
  constructor(
    @inject(DB_TYPES.DatabaseService) private readonly database: IDatabaseService,
    @inject(DB_TYPES.SettingsService) private readonly settings: ISettingsService,
    @inject(MODELS_TYPES.ResourcesRepository) private readonly resources: IResourcesRepository,
    @inject(PLANS_TYPES.DashboardsRepository) private readonly dashboards: IDashboardsRepository,
    @inject(PLANS_TYPES.PlansRepository) private readonly plans: IPlansRepository,
    @inject(MOBILE_TYPES.DashboardsRepository) private readonly mobile: IMobileDashboardsRepository,
  ) {}

  /** The preference rows of this database (whitelisted), by key. */
  private preferences(scope: DbScope): Record<string, unknown> {
    const rows = this.settings.get(this.database.open(scope));
    return cleanPreferences(Object.fromEntries(Object.entries(rows).map(([k, s]) => [k, s.value]))).kept;
  }

  summary(scope: DbScope): LibrarySummary {
    const prefs = this.preferences(scope);
    return {
      plans: this.dashboards.list(scope).dashboards.map((d) => ({
        bytes: d.bytes,
        versionBytes: this.plans
          .listVersions(scope, d.id)
          .filter((v) => v.manual)
          .map((v) => v.bytes),
        thumb: d.thumbRev > 0,
      })),
      mobile: this.mobile.list(scope).map((m) => ({ cards: m.cards })),
      preferences: { count: Object.keys(prefs).length, bytes: Buffer.byteLength(JSON.stringify(prefs)) },
      resources: this.resources.list(scope).map((r) => ({ kind: r.kind, hash: r.hash, size: r.size })),
    };
  }

  private plansDoc(scope: DbScope): { dashboards: BundleDashboard[]; plans: BundlePlan[] } {
    const { defaultId, dashboards } = this.dashboards.list(scope);
    const rows = this.settings.get(this.database.open(scope));
    const thumb = (id: number) => this.dashboards.getThumb(scope, id)?.data.toString('base64') ?? null;
    const plans = dashboards.map((d): BundlePlan => {
      const work = this.plans.getPlan(scope, d.id);
      const versions = this.plans
        .listVersions(scope, d.id)
        .filter((v) => v.manual)
        .slice(0, MAX_VERSIONS_PER_PLAN)
        .map((v) => {
          const text = this.plans.getVersion(scope, d.id, v.id);
          return { label: v.label, format: text.format, savedAt: v.savedAt, plan: asRecord(text.json) };
        });
      return {
        dashboardId: d.id,
        format: work?.format ?? 0,
        rev: work?.rev ?? 1,
        updatedAt: work?.updatedAt ?? d.updatedAt,
        plan: work ? asRecord(work.json) : null,
        view: rows[planSettingsKey(d.id)]?.value ?? null,
        versions,
      };
    });
    return {
      dashboards: dashboards.map((d) => ({
        id: d.id,
        name: d.name,
        icon: d.icon,
        color: d.color,
        description: d.description,
        home: d.id === defaultId,
        sort: d.sort,
        thumb: thumb(d.id),
      })),
      plans,
    };
  }

  private mobileDoc(scope: DbScope): BundleMobile[] {
    return this.mobile.list(scope).map((s): BundleMobile => {
      const m = this.mobile.get(scope, s.id);
      const config = { tabs: m.tabs, layout: m.layout, style: m.style, motion: m.motion, accent: m.accent, density: m.density, view: m.view, ...(m.look ? { look: m.look } : {}) };
      return { id: m.id, name: m.name, icon: m.icon, columns: m.columns, planId: m.planId, config, sort: m.sort };
    });
  }

  snapshot(scope: DbScope, include: readonly BackupPart[]): Snapshot {
    const { dashboards, plans } = include.includes('plans') ? this.plansDoc(scope) : { dashboards: [], plans: [] };
    return {
      dashboards,
      plans,
      mobile: include.includes('mobile') ? this.mobileDoc(scope) : [],
      settings: include.includes('preferences') ? this.preferences(scope) : {},
      resources: this.resources.list(scope).map((r) => ({
        info: { id: r.id, kind: r.kind, name: r.name, mime: r.mime, hash: r.hash, size: r.size, meta: isRecord(r.meta) ? r.meta : {}, createdAt: r.createdAt } satisfies BundleResource,
        read: () => {
          const stored = this.resources.get(scope, r.id);
          if (!stored) throw new Error(`the file of "${r.name}" disappeared while the bundle was written`);
          return stored.data;
        },
      })),
    };
  }

  existing(scope: DbScope): Existing {
    const resources = this.resources.list(scope);
    const totals = this.resources.totals(scope);
    return {
      plans: this.dashboards.list(scope).dashboards.map((d) => ({ id: d.id, name: d.name })),
      mobile: this.mobile.list(scope).map((m) => ({ id: m.id, name: m.name })),
      resources: new Map(resources.map((r) => [r.id, { kind: r.kind, hash: r.hash }])),
      hashes: new Set(resources.map((r) => r.hash)),
      settingKeys: new Set(Object.keys(this.settings.get(this.database.open(scope)))),
      freeBytes: Math.max(0, totals.limit - totals.bytes),
    };
  }

  apply(scope: DbScope, plan: ImportPlan, readFile: (hash: string) => Uint8Array, now = Date.now()): BackupResult {
    return applyImportPlan(
      { database: this.database, settings: this.settings, resources: this.resources, dashboards: this.dashboards, plans: this.plans, mobile: this.mobile },
      scope,
      plan,
      readFile,
      now,
    );
  }
}
