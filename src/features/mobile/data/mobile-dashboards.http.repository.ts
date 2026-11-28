import { injectable } from 'inversify';
import { ConflictError, asJson, request, sendJson } from '@/core/services/db/db-http.utils';
import {
  cleanMobileDashboard,
  cleanMobileIcon,
  cleanMobileName,
  type MobileDashboard,
  type MobileSummary,
} from '@/features/mobile/domain/mobile-dashboard.model';
import type { MobilePatch } from '@/features/mobile/domain/mobile-dashboard-input.utils';
import { MobileConflict } from '@/features/mobile/domain/mobile-dashboards.errors';
import type {
  IMobileDashboardsClient,
  NewMobileBody,
} from '@/features/mobile/domain/mobile-dashboards.http.repository.interface';

const URL_BASE = '/api/db/mobile';
const dashboardAt = async (path: string, init?: RequestInit) =>
  cleanMobileDashboard((await asJson<{ dashboard: unknown }>(path, init)).dashboard);

/** Typed calls to /api/db/mobile (docs/mobile.md). Errors are dbApi's: `NetError` (try again later), `ApiError` (the server said no), and here `MobileConflict`. */
@injectable()
export class MobileDashboardsHttpRepository implements IMobileDashboardsClient {
  async list(): Promise<MobileSummary[]> {
    const { dashboards } = await asJson<{ dashboards: MobileSummary[] }>(URL_BASE);
    return dashboards.map((s) => ({
      ...s,
      name: cleanMobileName(s.name) || 'Mobile',
      icon: cleanMobileIcon(s.icon),
    }));
  }

  /** A missing dashboard is an `ApiError` 404. */
  get(id: number): Promise<MobileDashboard> {
    return dashboardAt(`${URL_BASE}/${id}`);
  }

  create(body: NewMobileBody): Promise<MobileDashboard> {
    return dashboardAt(URL_BASE, sendJson('POST', body));
  }

  async save(
    id: number,
    baseRev: number,
    patch: MobilePatch,
    keepalive?: boolean,
  ): Promise<MobileDashboard> {
    try {
      return await dashboardAt(`${URL_BASE}/${id}`, sendJson('PUT', { baseRev, ...patch }, keepalive));
    } catch (e) {
      if (e instanceof ConflictError) throw new MobileConflict(cleanMobileDashboard(e.server));
      throw e;
    }
  }

  async remove(id: number): Promise<{ undoId: number }> {
    await request(`${URL_BASE}/${id}`, sendJson('DELETE', { confirm: true }));
    return { undoId: id };
  }

  undelete(id: number): Promise<MobileDashboard> {
    return dashboardAt(`${URL_BASE}/${id}/undelete`, { method: 'POST' });
  }

  duplicate(id: number): Promise<MobileDashboard> {
    return dashboardAt(`${URL_BASE}/${id}/duplicate`, { method: 'POST' });
  }

  async setOrder(ids: number[]): Promise<void> {
    await request(`${URL_BASE}/order`, sendJson('PUT', { ids }));
  }
}
