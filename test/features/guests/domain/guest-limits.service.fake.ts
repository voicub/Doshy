import type { IGuestLimitsService } from '@/features/guests/domain/guest-limits.service.interface';
import { createGuestLimits, type GuestLimits } from '@/features/guests/domain/guest-limits.utils';

/** The limits of one test: its own counters (never the process wide ones), or the ones the test hands in. */
export class FakeGuestLimitsService implements IGuestLimitsService {
  constructor(private readonly own: GuestLimits = createGuestLimits()) {}

  limits(): GuestLimits {
    return this.own;
  }
}
