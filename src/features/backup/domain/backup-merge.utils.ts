import { freeName } from '@/features/plans/domain/plan-identity.utils';
import { MAX_DASHBOARDS } from '@/features/plans/domain/plans.constants';
import { MAX_MOBILE } from '@/features/mobile/domain/mobile-dashboard.model';
import type {
  BackupPreview,
  Bundle,
  BundleDashboard,
  BundleMobile,
  BundlePlan,
  BundleResource,
  ImportMode,
  MobilePreview,
  PlanPreview,
  ResourceGroupPreview,
  ResourcePart,
} from './backup.model';
import { cleanPreferences } from './backup-settings.utils';
import { partOfKind } from './backup-resources.utils';

/** What this Doshy holds now, as far as a merge needs to know. */
export type Existing = {
  plans: { id: number; name: string }[];
  mobile: { id: number; name: string }[];
  resources: ReadonlyMap<string, { kind: string; hash: string }>;
  /** the SHA-256 of every stored file */
  hashes: ReadonlySet<string>;
  settingKeys: ReadonlySet<string>;
  /** bytes of file contents still allowed */
  freeBytes: number;
};

export type ResourceAction = 'add' | 'replace' | 'keep' | 'skip';
export type ResourceDecision = {
  resource: BundleResource;
  action: ResourceAction;
  differs: boolean;
  reason?: string;
};
export type PlanDecision = {
  dashboard: BundleDashboard;
  plan: BundlePlan | null;
  action: 'add' | 'replace';
  /** the name it ends up with */
  name: string;
  existingId: number | null;
};
export type MobileDecision = {
  mobile: BundleMobile;
  action: 'add' | 'replace';
  name: string;
  existingId: number | null;
};

/** Everything an apply does, decided without touching the database. The preview is made from the same decisions, so it never promises more or less than Apply does. */
export type ImportPlan = {
  mode: ImportMode;
  resources: ResourceDecision[];
  plans: PlanDecision[];
  mobile: MobileDecision[];
  /** the rows to write */
  preferences: Record<string, unknown>;
  preferencesKept: number;
  ignored: string[];
  blockers: string[];
  newBytes: number;
};

const lower = (s: string) => s.toLowerCase();

function decideResources(
  b: Bundle,
  ex: Existing,
  mode: ImportMode,
  skip: ReadonlyMap<string, string>,
) {
  return b.resources.map((r): ResourceDecision => {
    const reason = skip.get(r.id);
    if (reason) return { resource: r, action: 'skip', differs: false, reason };
    const here = ex.resources.get(r.id);
    if (!here) return { resource: r, action: 'add', differs: false };
    if (here.hash === r.hash && here.kind === r.kind)
      return { resource: r, action: 'keep', differs: false };
    return { resource: r, action: mode === 'replace' ? 'replace' : 'keep', differs: true };
  });
}

/** Plans are matched by name (ignoring case), because a plan's id is only a counter of one database. "Add" gives a taken name a number; "Replace" overwrites that plan. */
function decidePlans(b: Bundle, ex: Existing, mode: ImportMode): PlanDecision[] {
  const taken = ex.plans.map((p) => p.name);
  const byName = new Map(ex.plans.map((p) => [lower(p.name), p.id]));
  const plans = new Map(b.plans.map((p) => [p.dashboardId, p]));
  return [...b.dashboards]
    .sort((a, c) => a.sort - c.sort || a.id - c.id)
    .map((d): PlanDecision => {
      const plan = plans.get(d.id) ?? null;
      const existingId = byName.get(lower(d.name)) ?? null;
      if (existingId !== null && mode === 'replace')
        return { dashboard: d, plan, action: 'replace', name: d.name, existingId };
      const name = existingId === null ? d.name : freeName(d.name, taken);
      taken.push(name);
      return { dashboard: d, plan, action: 'add', name, existingId: null };
    });
}

function decideMobile(b: Bundle, ex: Existing, mode: ImportMode): MobileDecision[] {
  const taken = ex.mobile.map((m) => m.name);
  const byName = new Map(ex.mobile.map((m) => [lower(m.name), m.id]));
  return [...b.mobile]
    .sort((a, c) => a.sort - c.sort || a.id - c.id)
    .map((m): MobileDecision => {
      const existingId = byName.get(lower(m.name)) ?? null;
      if (existingId !== null && mode === 'replace')
        return { mobile: m, action: 'replace', name: m.name, existingId };
      const name = existingId === null ? m.name : freeName(m.name, taken);
      taken.push(name);
      return { mobile: m, action: 'add', name, existingId: null };
    });
}

/** Decides what an import does with this bundle in this Doshy. `skip` maps a resource id to why it cannot be imported (checked on the files). */
export function planImport(
  b: Bundle,
  ex: Existing,
  mode: ImportMode,
  skip: ReadonlyMap<string, string> = new Map(),
): ImportPlan {
  const resources = decideResources(b, ex, mode, skip);
  const plans = decidePlans(b, ex, mode);
  const mobile = decideMobile(b, ex, mode);
  const { kept, ignored } = cleanPreferences(b.settings);
  const apply = Object.fromEntries(
    Object.entries(kept).filter(([k]) => mode === 'replace' || !ex.settingKeys.has(k)),
  );

  const need = new Set<string>();
  let newBytes = 0;
  for (const d of resources)
    if (
      (d.action === 'add' || d.action === 'replace') &&
      !ex.hashes.has(d.resource.hash) &&
      !need.has(d.resource.hash)
    ) {
      need.add(d.resource.hash);
      newBytes += d.resource.size;
    }

  const blockers: string[] = [];
  const addedPlans = plans.filter((p) => p.action === 'add').length;
  if (ex.plans.length + addedPlans > MAX_DASHBOARDS)
    blockers.push(
      `There is room for ${MAX_DASHBOARDS} plans and this would make ${ex.plans.length + addedPlans}. Delete a plan or leave plans out.`,
    );
  const addedMobile = mobile.filter((m) => m.action === 'add').length;
  if (ex.mobile.length + addedMobile > MAX_MOBILE)
    blockers.push(
      `There is room for ${MAX_MOBILE} mobile dashboards and this would make ${ex.mobile.length + addedMobile}.`,
    );
  if (newBytes > ex.freeBytes)
    blockers.push(
      'There is not enough room for the files in this bundle. Delete some in Data and backups first.',
    );

  return {
    mode,
    resources,
    plans,
    mobile,
    preferences: apply,
    preferencesKept: Object.keys(kept).length - Object.keys(apply).length,
    ignored,
    blockers,
    newBytes,
  };
}

/** The `my_...` pieces a plan's items use. */
export function piecesUsedBy(plan: Record<string, unknown> | null): string[] {
  const items = plan && Array.isArray(plan.items) ? plan.items : [];
  const kinds = new Set<string>();
  for (const it of items)
    if (
      it &&
      typeof it === 'object' &&
      'kind' in it &&
      typeof it.kind === 'string' &&
      it.kind.startsWith('my_')
    )
      kinds.add(it.kind);
  return [...kinds].sort();
}

const NAMES = 100;

function group(part: ResourcePart, plan: ImportPlan): ResourceGroupPreview {
  const rows = plan.resources.filter((d) => partOfKind(d.resource.kind) === part);
  const added = rows.filter((d) => d.action === 'add');
  const bytes = new Set<string>();
  let newBytes = 0;
  for (const d of added)
    if (!bytes.has(d.resource.hash)) {
      bytes.add(d.resource.hash);
      newBytes += d.resource.size;
    }
  return {
    total: rows.length,
    added: added.length,
    present: rows.filter((d) => d.action === 'keep' && !d.differs).length,
    differs: rows.filter((d) => d.differs).length,
    skipped: rows.filter((d) => d.action === 'skip').length,
    newBytes,
    names: added.slice(0, NAMES).map((d) => d.resource.name),
  };
}

export type PreviewFacts = {
  /** ids of the models the bundle's pieces point at */
  referencedModels: readonly string[];
  /** the size of the uploaded zip */
  bytes: number;
  free: number;
  stageId: string;
};

/** The facts the person sees before pressing Apply, made from the plan of the default mode ("add"): `addedAs` is what "Add" would name a plan, `blockers` are "Add"'s (Apply checks the chosen mode again). */
export function previewOf(
  b: Bundle,
  ex: Existing,
  plan: ImportPlan,
  facts: PreviewFacts,
): BackupPreview {
  const pieces = new Set<string>();
  const models = new Set<string>();
  for (const [id, r] of ex.resources)
    (r.kind === 'piece' ? pieces : r.kind === 'model' ? models : null)?.add(id);
  const skipped = new Set(
    plan.resources.filter((d) => d.action === 'skip').map((d) => d.resource.id),
  );
  for (const d of plan.resources) {
    if (skipped.has(d.resource.id)) continue;
    if (d.resource.kind === 'piece') pieces.add(d.resource.id);
    if (d.resource.kind === 'model') models.add(d.resource.id);
  }
  const plans: PlanPreview[] = plan.plans.map((d) => ({
    name: d.dashboard.name,
    versions: d.plan?.versions.length ?? 0,
    exists: ex.plans.some((p) => lower(p.name) === lower(d.dashboard.name)),
    addedAs: d.name,
    home: d.dashboard.home,
    missingPieces: piecesUsedBy(d.plan?.plan ?? null).filter((k) => !pieces.has(k)),
  }));
  const mobile: MobilePreview[] = plan.mobile.map((d) => ({
    name: d.mobile.name,
    exists: ex.mobile.some((m) => lower(m.name) === lower(d.mobile.name)),
    addedAs: d.name,
  }));
  const fresh = Object.keys(cleanPreferences(b.settings).kept);
  return {
    stageId: facts.stageId,
    bytes: facts.bytes,
    format: b.manifest.format,
    appVersion: b.manifest.appVersion,
    createdAt: b.manifest.createdAt,
    includes: b.manifest.include,
    plans,
    resources: {
      pieces: group('pieces', plan),
      models: group('models', plan),
      pictures: group('pictures', plan),
    },
    mobile,
    preferences: {
      fresh: fresh.filter((k) => !ex.settingKeys.has(k)),
      set: fresh.filter((k) => ex.settingKeys.has(k)),
    },
    missingModels: [...new Set(facts.referencedModels)].filter((id) => !models.has(id)).sort(),
    ignored: [...b.notes, ...plan.ignored],
    blockers: plan.blockers,
    room: { needed: plan.newBytes, free: facts.free },
  };
}
