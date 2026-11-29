import { injectable } from 'inversify';
import { haFetch } from '@/core/services/home-assistant/ha-home.utils';
import type { IEnergyPrefsRepository } from '@/features/energy/domain/energy-prefs.repository.interface';
import { parseSources, type EnergySources } from '@/features/energy/domain/energy.utils';

const TIMEOUT_MS = 10_000;

@injectable()
export class EnergyPrefsHttpRepository implements IEnergyPrefsRepository {
  async guess(): Promise<EnergySources | null> {
    try {
      const res = await haFetch('/api/ha/energy-prefs', { cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) });
      const body: unknown = res.ok ? await res.json() : null;
      return typeof body === 'object' && body !== null && 'guess' in body && body.guess ? parseSources(body.guess) : null;
    } catch {
      return null;
    }
  }
}
