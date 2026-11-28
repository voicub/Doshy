import type { Summary } from '@/features/plans/domain/plan-doc.utils';

/** One plan as the plan list shows it ("dashboard" in the API and the database). */
export type Dashboard = {
  id: number;
  name: string;
  icon: string;
  color: string;
  description: string;
  sort: number;
  createdAt: number;
  /** newest change to the plan or to the identity */
  updatedAt: number;
  /** bumps with every thumbnail upload (the thumbnail URL is cached for good under `?v=thumbRev`) */
  thumbRev: number;
  /** the working plan: 0 / 0 / 0 / null while the dashboard has none yet */
  rev: number;
  format: number;
  bytes: number;
  summary: Summary | null;
  /** the Home Assistant this plan shows: a connection id (src/core/services/home-assistant/ha-connections.utils.ts), or null for the main home (the server's own HA_URL / HA_TOKEN) */
  haConnection: string | null;
};

export type DashboardList = { defaultId: number; dashboards: Dashboard[] };
