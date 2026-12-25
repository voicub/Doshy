import type { DbScope } from '@/core/services/db/database.service.interface';
import { HttpError } from '@/core/services/http/http.errors';
import { cleanText } from '@/core/services/db/text.utils';
import type { PlanInput } from '@/features/plans/domain/dashboard-input.utils';
import { MAX_PLAN_BYTES, tooBigPlan } from '@/features/plans/domain/plan-doc.utils';
import type { Version } from '@/features/plans/domain/plan-version.model';
import { KEEP_VERSIONS, SNAPSHOT_EVERY_MS } from '@/features/plans/domain/plans.constants';
import type {
  IPlansRepository,
  PlanPutResult,
  PlanSave,
  WorkingPlan,
} from '@/features/plans/domain/plans.repository.interface';
import { dashboardNotFound } from '@/features/plans/domain/dashboard-input.utils';
import { FakeBase } from '@test/support/fake-base';
import type { FakeDashboardsRepository } from './dashboards.repository.fake';

type StoredVersion = { version: Version; json: string; format: number; summary: string };
type Slot = { plan: (WorkingPlan & { summary: string }) | null; versions: StoredVersion[] };

const notFound = () => new HttpError(404, 'not_found', 'That version no longer exists.');
const emptySummary = (summary: string) => (summary ? JSON.parse(summary) : null);

/**
 * In-memory `IPlansRepository`. A dashboard that the given `FakeDashboardsRepository` does not hold (or has deleted) is 404, like the real one.
 * It keeps: optimistic revisions that only move on a change, a stale `baseRev` written nothing, automatic versions throttled to one per
 * `SNAPSHOT_EVERY_MS`, a forced version for overwrite, restore and "Save version now", the newest `KEEP_VERSIONS` of each kind, versions newest first.
 */
export class FakePlansRepository
  extends FakeBase<keyof IPlansRepository>
  implements IPlansRepository
{
  private slots = new Map<number, Slot>();
  private nextVersionId = 1;

  constructor(private readonly dashboards: FakeDashboardsRepository) {
    super();
  }

  private slot(id: number): Slot {
    if (!this.dashboards.exists(id)) throw dashboardNotFound();
    return this.slots.get(id) ?? { plan: null, versions: [] };
  }

  private store(id: number, slot: Slot): void {
    this.slots = new Map(this.slots).set(id, slot);
  }

  private addVersion(
    slot: Slot,
    label: string,
    manual: boolean,
    now: number,
    source: { json: string; format: number; summary: string; rev: number; updatedAt: number },
  ): Slot {
    const version: Version = {
      id: this.nextVersionId++,
      label,
      manual,
      rev: source.rev,
      savedAt: now,
      changedAt: source.updatedAt,
      bytes: Buffer.byteLength(source.json),
      summary: emptySummary(source.summary),
    };
    const mine = [
      ...slot.versions,
      { version, json: source.json, format: source.format, summary: source.summary },
    ];
    const kept = (manualKind: boolean) =>
      mine.filter((v) => v.version.manual === manualKind).slice(-KEEP_VERSIONS);
    return {
      ...slot,
      versions: [...kept(false), ...kept(true)].sort((a, b) => a.version.id - b.version.id),
    };
  }

  private snapshotOf(
    plan: Slot['plan'],
    now: number,
    label: string,
    manual: boolean,
    slot: Slot,
  ): Slot {
    if (!plan) return slot;
    return this.addVersion(slot, label, manual, now, plan);
  }

  getPlan(scope: DbScope, dashboardId: number): WorkingPlan | null {
    this.record('getPlan', [scope, dashboardId]);
    const { plan } = this.slot(dashboardId);
    return plan
      ? { rev: plan.rev, updatedAt: plan.updatedAt, format: plan.format, json: plan.json }
      : null;
  }

  getPlanRev(scope: DbScope, dashboardId: number): number | null {
    this.record('getPlanRev', [scope, dashboardId]);
    return this.slot(dashboardId).plan?.rev ?? null;
  }

  putPlan(scope: DbScope, dashboardId: number, input: PlanSave, now = 1000): PlanPutResult {
    this.record('putPlan', [scope, dashboardId, input, now]);
    if (Buffer.byteLength(input.json) > MAX_PLAN_BYTES) throw tooBigPlan();
    const slot = this.slot(dashboardId);
    const summary = input.summary ?? '';
    const fresh = { json: input.json, format: input.format, summary, updatedAt: now };
    if (!slot.plan) {
      this.store(dashboardId, { ...slot, plan: { ...fresh, rev: 1 } });
      return { ok: true, rev: 1, updatedAt: now, changed: true };
    }
    if (slot.plan.rev !== input.baseRev) return { ok: false, server: this.getPlanQuietly(slot) };
    if (slot.plan.format === input.format && slot.plan.json === input.json)
      return { ok: true, rev: slot.plan.rev, updatedAt: slot.plan.updatedAt, changed: false };
    const last = slot.versions[slot.versions.length - 1];
    const throttled = last !== undefined && now - last.version.savedAt < SNAPSHOT_EVERY_MS;
    const withVersion = input.overwrite
      ? this.snapshotOf(slot.plan, now, 'Before overwrite', false, slot)
      : throttled
        ? slot
        : this.snapshotOf(slot.plan, now, '', false, slot);
    const rev = slot.plan.rev + 1;
    this.store(dashboardId, { ...withVersion, plan: { ...fresh, rev } });
    return { ok: true, rev, updatedAt: now, changed: true };
  }

  private getPlanQuietly(slot: Slot): WorkingPlan | null {
    const p = slot.plan;
    return p ? { rev: p.rev, updatedAt: p.updatedAt, format: p.format, json: p.json } : null;
  }

  listVersions(scope: DbScope, dashboardId: number): Version[] {
    this.record('listVersions', [scope, dashboardId]);
    return [...this.slot(dashboardId).versions].reverse().map((v) => v.version);
  }

  getVersion(scope: DbScope, dashboardId: number, id: number): { format: number; json: string } {
    this.record('getVersion', [scope, dashboardId, id]);
    const v = this.slot(dashboardId).versions.find((x) => x.version.id === id);
    if (!v) throw notFound();
    return { format: v.format, json: v.json };
  }

  saveVersion(scope: DbScope, dashboardId: number, label: unknown, now = 1000): Version {
    this.record('saveVersion', [scope, dashboardId, label, now]);
    const slot = this.slot(dashboardId);
    if (!slot.plan) throw new HttpError(409, 'empty', 'There is no plan to save yet.');
    const next = this.snapshotOf(slot.plan, now, cleanText(label, 60, 'Saved version'), true, slot);
    this.store(dashboardId, next);
    return next.versions[next.versions.length - 1].version;
  }

  saveVersionOf(
    scope: DbScope,
    dashboardId: number,
    plan: PlanInput,
    label: unknown,
    now = 1000,
  ): Version {
    this.record('saveVersionOf', [scope, dashboardId, plan, label, now]);
    if (Buffer.byteLength(plan.json) > MAX_PLAN_BYTES) throw tooBigPlan();
    const slot = this.slot(dashboardId);
    const next = this.addVersion(slot, cleanText(label, 60, 'Saved version'), true, now, {
      ...plan,
      rev: slot.plan?.rev ?? 0,
      updatedAt: now,
    });
    this.store(dashboardId, next);
    return next.versions[next.versions.length - 1].version;
  }

  restoreVersion(scope: DbScope, dashboardId: number, id: number, now = 1000): WorkingPlan {
    this.record('restoreVersion', [scope, dashboardId, id, now]);
    const slot = this.slot(dashboardId);
    const v = slot.versions.find((x) => x.version.id === id);
    if (!v) throw notFound();
    const cur = slot.plan;
    if (cur && cur.json === v.json && cur.format === v.format)
      return this.getPlanQuietly(slot) as WorkingPlan;
    const withVersion = this.snapshotOf(cur, now, 'Before restore', false, slot);
    const plan = {
      json: v.json,
      format: v.format,
      summary: v.summary,
      updatedAt: now,
      rev: (cur?.rev ?? 0) + 1,
    };
    this.store(dashboardId, { ...withVersion, plan });
    return { rev: plan.rev, updatedAt: now, format: v.format, json: v.json };
  }
}
