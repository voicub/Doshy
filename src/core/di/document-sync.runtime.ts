import { getInjection } from './container';
import '@/features/models/domain/models.module'; // binds the pending uploads the engine looks up when needed
import { DB_TYPES } from '@/core/services/db/db.types';
import type { IPendingUploads } from '@/core/services/db/pending-uploads.service.interface';
import { PlansHttpRepository } from '@/features/plans/data/plans.http.repository';
import { PlanSyncService } from '@/features/plans/application/plan-sync.service';

/**
 * The one sync engine of the page, composed here instead of resolved through the container: every persisted store calls `dbStorage` while its module
 * loads, which can happen while the container itself is still loading (the container binds modules whose classes use those stores), so the engine
 * must not need the container to exist. `PlansModule` binds this same instance for the code that resolves it with `getInjection`.
 * The models still to be sent are resolved when needed (they may not be bound: a test, an embedded page).
 */
const pendingUploads = (): IPendingUploads | undefined => {
  try {
    return getInjection<IPendingUploads>(DB_TYPES.PendingUploads);
  } catch {
    return undefined;
  }
};

export const documentSync: PlanSyncService = new PlanSyncService(
  new PlansHttpRepository(),
  pendingUploads,
);
