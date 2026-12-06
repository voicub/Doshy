import { ApiError, NetError } from '@/core/services/db/db-http.utils';

/** A plan action refused for a reason we wrote in plain words (shown as is). */
export class PlanMessage extends Error {}

/** The sentence for a failed plan action: the server's own words (`ApiError`, `NetError`, `PlanMessage` are written for people), else `fallback`. Never another error's raw text. */
export function planErrorText(
  e: unknown,
  fallback = 'Something went wrong. Please try again.',
): string {
  return e instanceof ApiError || e instanceof NetError || e instanceof PlanMessage
    ? e.message
    : fallback;
}
