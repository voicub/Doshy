import { injectable } from 'inversify';
import { createGuestLimits, type GuestLimits } from '@/features/guests/domain/guest-limits.utils';
import type { IGuestLimitsService } from '@/features/guests/domain/guest-limits.service.interface';

// On globalThis so Next's dev hot reload (which re-evaluates modules) does not hand an attacker a fresh set of tries.
const g = globalThis as typeof globalThis & { __doshyGuestLimits?: GuestLimits };

@injectable()
export class GuestLimitsService implements IGuestLimitsService {
  limits(): GuestLimits {
    return (g.__doshyGuestLimits ??= createGuestLimits());
  }
}
