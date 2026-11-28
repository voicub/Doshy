import { injectable } from 'inversify';
import { NetError, asJson, request, sendJson, type ServerPlan } from '@/core/services/db/db-http.utils';
import {
  deleteResource,
  fetchResources,
  putResource,
} from '@/core/services/db/db-resources.utils';
import { timedOut } from '@/core/utils/request-timeout.utils';
import type { Dashboard } from '@/features/plans/domain/dashboard.model';
import type { Version } from '@/features/plans/domain/plan-version.model';
import type {
  DashboardsAnswer,
  IPlansClient,
  NewPlanBody,
  PlanIdentityPatch,
  PlanReply,
  ServerSettings,
} from '@/features/plans/domain/plans.http.repository.interface';

const planUrl = (id: number) => `/api/db/dashboards/${id}`;

async function readDashboards(res: Response): Promise<DashboardsAnswer> {
  try {
    return { list: await res.json(), etag: res.headers.get('etag') };
  } catch (e) {
    throw timedOut(e) ? new NetError('The server stopped answering.') : e;
  }
}

const dashboardReply = async (path: string, init: RequestInit) =>
  (await asJson<{ dashboard: Dashboard }>(path, init)).dashboard;

/** Typed calls to /api/db/dashboards (docs/multi-plan-design.md), /api/db/settings and the piece resources. */
@injectable()
export class PlansHttpRepository implements IPlansClient {
  async fetchSettings(): Promise<ServerSettings> {
    return (await asJson<{ settings: ServerSettings }>('/api/db/settings')).settings;
  }

  saveSettings(settings: Record<string, unknown>, keepalive?: boolean): Promise<void> {
    return request('/api/db/settings', sendJson('PUT', { settings }, keepalive)).then(
      () => undefined,
    );
  }

  fetchPlan(id: number, since?: number): Promise<PlanReply> {
    return asJson<PlanReply>(
      since === undefined ? `${planUrl(id)}/plan` : `${planUrl(id)}/plan?since=${since}`,
    );
  }

  savePlan(
    id: number,
    body: { plan: unknown; baseRev: number; format: number; overwrite?: boolean },
    keepalive?: boolean,
  ) {
    return asJson<{ rev: number; updatedAt: number; changed: boolean }>(
      `${planUrl(id)}/plan`,
      sendJson('PUT', body, keepalive),
    );
  }

  async fetchVersions(id: number): Promise<Version[]> {
    return (await asJson<{ versions: Version[] }>(`${planUrl(id)}/versions`)).versions;
  }

  async saveVersion(
    id: number,
    label = '',
    plan?: { plan: unknown; format: number },
  ): Promise<Version> {
    const body = { label, ...(plan ? { plan: plan.plan, format: plan.format } : {}) };
    return (await asJson<{ version: Version }>(`${planUrl(id)}/versions`, sendJson('POST', body)))
      .version;
  }

  restoreVersion(id: number, versionId: number): Promise<ServerPlan> {
    return asJson<ServerPlan>(`${planUrl(id)}/restore`, sendJson('POST', { id: versionId }));
  }

  async fetchDashboards(): Promise<DashboardsAnswer> {
    return readDashboards(await request('/api/db/dashboards'));
  }

  async fetchDashboardsIfChanged(etag: string | null): Promise<DashboardsAnswer | null> {
    const res = await request('/api/db/dashboards', etag ? { headers: { 'if-none-match': etag } } : {});
    return res.status === 304 ? null : readDashboards(res);
  }

  createDashboard(body: NewPlanBody): Promise<Dashboard> {
    return dashboardReply('/api/db/dashboards', sendJson('POST', body));
  }

  patchDashboard(id: number, patch: PlanIdentityPatch): Promise<Dashboard> {
    return dashboardReply(planUrl(id), sendJson('PATCH', patch));
  }

  deleteDashboard(id: number): Promise<void> {
    return request(planUrl(id), { method: 'DELETE' }).then(() => undefined);
  }

  undeleteDashboard(id: number): Promise<Dashboard> {
    return dashboardReply(`${planUrl(id)}/undelete`, { method: 'POST' });
  }

  setDefaultDashboard(id: number): Promise<void> {
    return request('/api/db/dashboards/default', sendJson('PUT', { id })).then(() => undefined);
  }

  setDashboardOrder(ids: number[]): Promise<void> {
    return request('/api/db/dashboards/order', sendJson('PUT', { ids })).then(() => undefined);
  }

  putThumb(id: number, webp: Blob): Promise<number> {
    return asJson<{ thumbRev: number }>(`${planUrl(id)}/thumb`, {
      method: 'PUT',
      headers: { 'content-type': 'image/webp' },
      body: webp,
    }).then((x) => x.thumbRev);
  }

  fetchResources = fetchResources;
  putResource = putResource;
  deleteResource = deleteResource;
}
