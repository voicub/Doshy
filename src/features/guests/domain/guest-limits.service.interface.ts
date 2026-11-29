import type { GuestLimits } from './guest-limits.utils';

/** The request counters and the wrong-PIN lockout of the guest routes. They live in this process only (a restart clears them). */
export interface IGuestLimitsService {
  limits(): GuestLimits;
}
