import { injectable } from 'inversify';
import { REQUEST_TIMEOUT_MS, within } from '@/core/utils/request-timeout.utils';
import type { ICurtainAutomationClient } from '@/features/appliances/domain/curtain-automation.http.repository.interface';
import {
  parseCurtainStatus,
  type CurtainAutomationStatus,
} from '@/features/appliances/domain/curtain-automation.model';

/** GET /api/automation/curtains: what the dawn rule did last. */
@injectable()
export class CurtainAutomationHttpRepository implements ICurtainAutomationClient {
  async status(): Promise<CurtainAutomationStatus | undefined> {
    try {
      const res = await fetch('/api/automation/curtains', {
        cache: 'no-store',
        signal: within(REQUEST_TIMEOUT_MS),
      });
      return res.ok ? parseCurtainStatus(await res.json()) : undefined;
    } catch {
      return undefined; // no record to show is the same as no line: the card works without it
    }
  }
}
