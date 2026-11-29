import { isRecord } from '@/core/utils/guards.utils';
import { HttpError } from '@/core/services/http/http.errors';
import {
  parseSettings,
  type AdvisorSettings,
} from '@/features/advisor/domain/advisor-settings.utils';

/** A checked PUT body: the settings with every field validated, and what to do with the ENTSO-E token (at most one of the two). */
export type AdvisorSettingsSave = {
  settings: AdvisorSettings;
  token: string | null;
  clearToken: boolean;
};

const TOKEN = /^[A-Za-z0-9-]{8,128}$/;
const KEYS = ['settings', 'token', 'clearToken'];

/** Validates the body of PUT /api/advisor/settings. Throws HttpError 400 for anything but `{ settings, token?, clearToken? }`. */
export function parseSettingsSave(body: unknown): AdvisorSettingsSave {
  const bad = () =>
    new HttpError(400, 'bad_request', 'Send settings and an optional ENTSO-E token.');
  if (
    !isRecord(body) ||
    !isRecord(body.settings) ||
    Object.keys(body).some((k) => !KEYS.includes(k))
  )
    throw bad();
  if (body.clearToken !== undefined && typeof body.clearToken !== 'boolean') throw bad();
  if (body.token !== undefined && (typeof body.token !== 'string' || !TOKEN.test(body.token)))
    throw bad();
  if (body.token !== undefined && body.clearToken === true) throw bad();
  return {
    settings: parseSettings(body.settings),
    token: typeof body.token === 'string' ? body.token : null,
    clearToken: body.clearToken === true,
  };
}
