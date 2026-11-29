// Browser side of POST /api/ha/scene (the Home Assistant token never leaves the server).
import { injectable } from 'inversify';
import { isRecord } from '@/core/utils/guards.utils';
import { haFetch } from '@/core/services/home-assistant/ha-home.utils';
import { REQUEST_TIMEOUT_MS, within } from '@/core/utils/request-timeout.utils';
import { assertLive } from '@/features/replay/domain/replay-gate.utils';
import type { ActionResult, IScenesClient } from '@/features/scenes/domain/scenes.http.repository.interface';
import { inBatches, type SceneAction } from '@/features/scenes/domain/scenes.utils';

/** The plain sentence a failed reply carries (our routes answer `{ error }`), else a generic one. */
async function failure(res: Response): Promise<Error> {
  const body: unknown = await res.json().catch(() => null);
  return new Error(isRecord(body) && typeof body.error === 'string' ? body.error : `The dashboard server answered ${res.status}.`);
}

async function post(path: string, body: unknown): Promise<unknown> {
  assertLive(); // history replay: nothing may reach Home Assistant
  const res = await haFetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: within(REQUEST_TIMEOUT_MS) });
  if (!res.ok) throw await failure(res);
  return res.json().catch(() => null);
}

@injectable()
export class ScenesHttpRepository implements IScenesClient {
  async postScene(actions: readonly SceneAction[]): Promise<ActionResult[]> {
    const out: ActionResult[] = [];
    for (const batch of inBatches(actions)) {
      const reply = await post('/api/ha/scene', { actions: batch });
      const results = isRecord(reply) && Array.isArray(reply.results) ? reply.results : [];
      for (const r of results) out.push(isRecord(r) && r.ok === true ? { ok: true } : { ok: false, error: isRecord(r) && typeof r.error === 'string' ? r.error : 'Home Assistant did not answer' });
    }
    return out;
  }
}
