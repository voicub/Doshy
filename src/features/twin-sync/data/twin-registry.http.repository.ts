import { injectable } from 'inversify';
import { haFetch } from '@/core/services/home-assistant/ha-home.utils';
import { isRecord } from '@/core/utils/guards.utils';
import { REQUEST_TIMEOUT_MS, within } from '@/core/utils/request-timeout.utils';
import type { ITwinRegistryClient } from '@/features/twin-sync/domain/twin-registry.http.repository.interface';
import { parseRegistry, type HaRegistry } from '@/features/twin-sync/domain/twin-registry.model';

@injectable()
export class TwinRegistryHttpRepository implements ITwinRegistryClient {
  async fetch(): Promise<HaRegistry> {
    const res = await haFetch('/api/ha/registry', { cache: 'no-store', signal: within(REQUEST_TIMEOUT_MS) });
    if (!res.ok) {
      const sent: unknown = await res.json().catch(() => null);
      throw new Error(isRecord(sent) && typeof sent.error === 'string' ? sent.error : `HTTP ${res.status}`);
    }
    const registry = parseRegistry(await res.json());
    if (!registry) throw new Error('The server sent a registry this page cannot read.');
    return registry;
  }
}
