import { badRequest } from '@/core/services/db/validate.utils';
import { cleanText } from '@/core/services/db/text.utils';
import { isRecord } from '@/core/utils/guards.utils';
import type { NewLink } from './guest-link.model';
import { EXPIRY_CHOICES, MAX_LABEL, PIN_RE, type Expiry } from './guest-links.constants';

const isExpiry = (v: unknown): v is Expiry =>
  typeof v === 'string' && Object.hasOwn(EXPIRY_CHOICES, v);

/** A create request's JSON body, checked. Unknown fields are ignored; every known one must have the right type. */
export function parseNewLink(body: unknown): NewLink {
  if (!isRecord(body)) throw badRequest('That is not a request the server understands.');
  const { dashboardId, label, pin, expires, live, location } = body;
  if (typeof dashboardId !== 'number' || !Number.isInteger(dashboardId) || dashboardId < 1)
    throw badRequest('Say which plan to share.');
  if (label !== undefined && typeof label !== 'string')
    throw badRequest('The name of the link has to be text.');
  if (
    pin !== undefined &&
    pin !== null &&
    (typeof pin !== 'string' || (pin !== '' && !PIN_RE.test(pin)))
  )
    throw badRequest('A PIN is 4 to 8 digits.');
  if (!isExpiry(expires)) throw badRequest('Choose how long the link should work.');
  for (const flag of [live, location])
    if (flag !== undefined && typeof flag !== 'boolean')
      throw badRequest('That option is on or off.');
  return {
    dashboardId,
    label: cleanText(label, MAX_LABEL, ''),
    pin: typeof pin === 'string' && pin !== '' ? pin : null,
    expires,
    live: live === true,
    location: location === true,
  };
}
