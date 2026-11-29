// GET /api/ha/routines against Home Assistant: the history of the asked-for devices, the home's time zone and place, and what its automations already do. Read-only. The
// fetch comes from IHomeAssistantService, so a test can never reach a real Home Assistant.
import { inject, injectable } from 'inversify';
import type { HaFetch } from '@/core/services/home-assistant/ha-call.utils';
import { homePlace } from '@/core/services/home-assistant/ha-place.utils';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type {
  HaHome,
  IHomeAssistantService,
} from '@/core/services/home-assistant/home-assistant.service.interface';
import { isRecord } from '@/core/utils/guards.utils';
import { coversOfConfig } from '@/features/routines/domain/routines-coverage.utils';
import { historyPaths, shapeChanges, spanFor } from '@/features/routines/domain/routines-history.utils';
import type { ChangeEvent, Covered, RoutinesWire } from '@/features/routines/domain/routines-wire.utils';
import type { IRoutinesGateway } from '@/features/routines/domain/routines.gateway.interface';

const HISTORY_TIMEOUT_MS = 30_000; // weeks of a hundred devices take the recorder a while
const MAX_AUTOMATIONS = 150;
const AT_ONCE = 10;

async function history(
  fetchHa: HaFetch,
  entities: readonly string[],
  from: number,
  to: number,
): Promise<Record<string, ChangeEvent[]>> {
  const answers = await Promise.all(
    historyPaths(entities, from, to).map(async (path) => {
      const res = await fetchHa(path, { signal: AbortSignal.timeout(HISTORY_TIMEOUT_MS) });
      if (!res.ok) throw new Error(`Home Assistant HTTP ${res.status}`);
      const body: unknown = await res.json();
      return body;
    }),
  );
  return shapeChanges(answers, entities, from);
}

/** The ids of the switched-on automations (the first MAX_AUTOMATIONS), or null when the states cannot be read. */
async function automationIds(fetchHa: HaFetch): Promise<string[] | null> {
  const res = await fetchHa('states');
  const states: unknown = res.ok ? await res.json() : null;
  if (!Array.isArray(states)) return null;
  return states
    .flatMap((s: unknown) => {
      const attrs = isRecord(s) && isRecord(s.attributes) ? s.attributes : null;
      const on =
        isRecord(s) &&
        typeof s.entity_id === 'string' &&
        s.entity_id.startsWith('automation.') &&
        s.state !== 'off';
      return on && typeof attrs?.id === 'string' ? [attrs.id] : [];
    })
    .slice(0, MAX_AUTOMATIONS);
}

/** What the switched-on automations do to devices at set times. Null when Home Assistant will not show their configs (the token is not an administrator's) or cannot be asked. */
async function existingAutomations(fetchHa: HaFetch): Promise<Covered[] | null> {
  try {
    const ids = await automationIds(fetchHa);
    if (!ids) return null;
    const covers: Covered[] = [];
    for (let i = 0; i < ids.length; i += AT_ONCE) {
      const configs = await Promise.all(
        ids
          .slice(i, i + AT_ONCE)
          .map((id) => fetchHa(`config/automation/config/${encodeURIComponent(id)}`)),
      );
      if (configs.some((c) => c.status === 401 || c.status === 403)) return null;
      for (const c of configs)
        if (c.ok) covers.push(...coversOfConfig(await c.json().catch(() => null)));
    }
    return covers;
  } catch {
    return null;
  }
}

@injectable()
export class RoutinesGateway implements IRoutinesGateway {
  constructor(@inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService) {}

  async load(
    home: HaHome,
    entities: readonly string[],
    days: number,
    now: number,
  ): Promise<RoutinesWire> {
    const fetchHa = this.ha.fetchOf(home);
    const { from, to } = spanFor(days, now);
    const [entitiesWire, place, covers] = await Promise.all([
      history(fetchHa, entities, from, to),
      homePlace(fetchHa),
      existingAutomations(fetchHa),
    ]);
    return { from, to, days, ...place, entities: entitiesWire, covers };
  }
}
