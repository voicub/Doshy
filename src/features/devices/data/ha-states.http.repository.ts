// Browser-side client for our own /api/ha/* routes (the HA token never leaves the server).
import { injectable } from 'inversify';
import { currentHome, haFetch, homeHeaders, homeKnown } from '@/core/services/home-assistant/ha-home.utils';
import { REQUEST_TIMEOUT_MS, timedOut, within } from '@/core/utils/request-timeout.utils';
import { noteStaleAnswer } from '@/features/offline/domain/offline-status.utils';
import { cachedAtOf, haStaleAtOf, isStaleAnswer } from '@/core/services/http/stale-answer.utils';
import type { HAState, ServiceCall } from '@/features/devices/domain/ha-state.model';
import type { IHaStatesRepository } from '@/features/devices/domain/ha-states.repository.interface';
import { assertLive } from '@/features/replay/domain/replay-gate.utils';

/** The refusal Home Assistant (or our server) gave, as a plain sentence. */
async function failure(res: Response): Promise<Error> {
  return new Error((await res.json().catch(() => null))?.error ?? `HTTP ${res.status}`);
}

@injectable()
export class HaStatesHttpRepository implements IHaStatesRepository {
  // The last list the server sent for one home and its ETag: while Home Assistant reports nothing new the server answers an empty 304 instead of re-sending ~250 KB.
  // It is remembered with the home it came from, so another home's list (or validator) is never offered back after a plan switch.
  private known: { home: string | null; etag: string; list: HAState[] } | null = null;

  /** `fetchFn` and `timeoutMs` are test seams: nothing in the app passes them. */
  async fetchStates(fetchFn: typeof fetch = fetch, timeoutMs = REQUEST_TIMEOUT_MS): Promise<HAState[]> {
    await homeKnown(); // the first poll must ask the home the plan on screen shows, not the main one
    const home = currentHome();
    const mine = this.known?.home === home ? this.known : null;
    try {
      const res = await fetchFn('/api/ha/states', {
        cache: 'no-store',
        headers: { ...homeHeaders(), ...(mine ? { 'If-None-Match': mine.etag } : {}) },
        signal: within(timeoutMs),
      });
      const slowAt = isStaleAnswer(res.headers) ? null : haStaleAtOf(res.headers); // the offline worker replays every stored header: its copy is 'offline', not 'slow'
      // the chip (src/features/offline/domain/offline-status.utils.ts) says which, and how old
      noteStaleAnswer(slowAt ?? cachedAtOf(res.headers), slowAt !== null);
      if (res.status === 304 && mine) return mine.list;
      if (!res.ok) throw await failure(res);
      const list: HAState[] = await res.json();
      const etag = res.headers.get('etag');
      this.known = etag ? { home, etag, list } : null;
      return list;
    } catch (e) {
      throw timedOut(e) ? new Error('The dashboard server did not answer') : e;
    }
  }

  async toggleEntity(entityId: string): Promise<void> {
    assertLive(); // history replay: nothing may reach Home Assistant
    const res = await haFetch('/api/ha/toggle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entity_id: entityId }),
      signal: within(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) throw await failure(res);
  }

  async callService(call: ServiceCall): Promise<void> {
    assertLive();
    const res = await haFetch('/api/ha/service', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(call),
      signal: within(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) throw await failure(res);
  }
}
