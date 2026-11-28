import { ApiError } from '@/core/services/db/db-http.utils';
import type { MobileDashboard } from './mobile-dashboard.model';

/** Another device saved first. `current` is its copy; nothing was written. */
export class MobileConflict extends ApiError {
  readonly current: MobileDashboard;
  constructor(current: MobileDashboard) {
    super(409, 'conflict', 'Someone saved a newer version of this dashboard first.');
    this.current = current;
  }
}
