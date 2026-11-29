import { injectable } from 'inversify';
import { isRecord } from '@/core/utils/guards.utils';
import { haFetch } from '@/core/services/home-assistant/ha-home.utils';
import type { AdvisorPlace } from '@/features/advisor/domain/advisor-data.model';
import type { HourPoint, PvSlot } from '@/features/advisor/domain/advisor-forecast.utils';
import { cleanSlots } from '@/features/advisor/domain/advisor-prices.utils';
import { parseSettings, type AdvisorSettings } from '@/features/advisor/domain/advisor-settings.utils';
import { validZone } from '@/features/advisor/domain/advisor-time.utils';
import type {
  AdvisorSettingsReply,
  AdvisorWireData,
  IAdvisorRepository,
} from '@/features/advisor/domain/advisor.repository.interface';

const REQUEST_TIMEOUT_MS = 25_000;
const UNREACHABLE = 'The advisor could not reach its data. Your last result is still shown.';

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const nullable = (v: unknown): v is number | null => v === null || finite(v);

function hoursOf(raw: unknown): HourPoint[] {
  return Array.isArray(raw)
    ? raw
        .slice(0, 192)
        .filter(
          (h): h is HourPoint =>
            isRecord(h) && finite(h.t) && nullable(h.tempC) && nullable(h.cloud) && nullable(h.ghi) && nullable(h.rainChance) && nullable(h.pressureHpa),
        )
    : [];
}

function pvOf(raw: unknown): PvSlot[] {
  return Array.isArray(raw)
    ? raw.slice(0, 800).filter((p): p is PvSlot => isRecord(p) && finite(p.start) && finite(p.end) && p.end > p.start && finite(p.kw) && p.kw >= 0)
    : [];
}

function pricesOf(raw: unknown) {
  return Array.isArray(raw)
    ? cleanSlots(raw.filter((p): p is { start: number; end: number; price: number } => isRecord(p) && finite(p.start) && finite(p.end) && finite(p.price)))
    : [];
}

function placeOf(raw: unknown): AdvisorPlace | null {
  return isRecord(raw) && finite(raw.lat) && finite(raw.lon) ? { lat: raw.lat, lon: raw.lon } : null;
}

const notesOf = (raw: unknown): string[] =>
  Array.isArray(raw) ? raw.filter((n): n is string => typeof n === 'string').slice(0, 20) : [];

async function request(path: string, init?: RequestInit): Promise<Record<string, unknown>> {
  const response = await haFetch(path, { ...init, cache: 'no-store', signal: init?.signal ?? AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  const body: unknown = await response.json();
  if (!response.ok || !isRecord(body)) throw new Error(isRecord(body) && typeof body.error === 'string' ? body.error : UNREACHABLE);
  return body;
}

const settingsReply = (body: Record<string, unknown>): AdvisorSettingsReply => ({ settings: parseSettings(body.settings), tokenSaved: body.tokenSaved === true });

@injectable()
export class AdvisorHttpRepository implements IAdvisorRepository {
  async loadSettings(): Promise<AdvisorSettingsReply> {
    return settingsReply(await request('/api/advisor/settings'));
  }

  async saveSettings(settings: AdvisorSettings, token?: string, clearToken?: boolean): Promise<AdvisorSettingsReply> {
    const body = JSON.stringify({ settings: parseSettings(settings), ...(token ? { token } : {}), ...(clearToken ? { clearToken: true } : {}) });
    return settingsReply(await request('/api/advisor/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body }));
  }

  async loadData(place: AdvisorPlace | undefined, signal: AbortSignal): Promise<AdvisorWireData> {
    const query = place ? `?lat=${place.lat}&lon=${place.lon}` : '';
    const data = await request(`/api/advisor/data${query}`, { signal });
    return {
      zone: validZone(data.zone) ?? 'UTC',
      place: placeOf(data.place),
      prices: pricesOf(data.prices),
      pv: pvOf(data.pv),
      hours: hoursOf(data.hours),
      currency: typeof data.currency === 'string' && /^[A-Z]{3}$/.test(data.currency) ? data.currency : null,
      notes: notesOf(data.notes),
      updatedAt: finite(data.updatedAt) ? data.updatedAt : null,
    };
  }
}
