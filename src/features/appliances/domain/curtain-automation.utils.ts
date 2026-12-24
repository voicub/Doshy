import { curtainLayers } from './curtain.utils';
import { MAX_BACKOFF_MS, MAX_CURTAINS, TICK_MS } from './curtain-automation.constants';
import type { AutomationCurtain } from './curtain-automation.model';

const ENTITY = /^cover\.[a-z0-9_]+$/;

/** The window curtains of a plan that have a linked cover and the dawn rule on. Anything odd in the plan is ignored. */
export function curtainsOf(planJson: string): AutomationCurtain[] {
  let plan: unknown;
  try {
    plan = JSON.parse(planJson);
  } catch {
    return [];
  }
  const items: unknown =
    plan && typeof plan === 'object' && 'items' in plan ? plan.items : undefined;
  if (!Array.isArray(items)) return [];
  const out: AutomationCurtain[] = [];
  for (const it of items) {
    if (!it || typeof it !== 'object' || typeof it.id !== 'string' || typeof it.kind !== 'string')
      continue;
    const params =
      it.params && typeof it.params === 'object' && !Array.isArray(it.params)
        ? it.params
        : undefined;
    // a custom piece has no catalog entry here: it is a real-model curtain only when its item says so, and only a blackout one is driven
    const eligible = it.kind.startsWith('my_')
      ? params?.curtainRole === 'blackout'
      : it.kind.includes('curtain');
    if (!eligible) continue;
    const b = curtainLayers({
      entity: typeof it.entity === 'string' ? it.entity : undefined,
      params,
    }).blackout;
    if (b.entity && ENTITY.test(b.entity) && b.dawn && out.length < MAX_CURTAINS)
      out.push({ id: it.id, entity: b.entity, rule: { dawn: true, openAt: b.openAt } });
  }
  return out;
}

/** Delay before the next look: a minute, doubling after each failed look up to 15 minutes. */
export const nextDelay = (failures: number): number =>
  Math.min(TICK_MS * 2 ** failures, MAX_BACKOFF_MS);

/** HOUSEY_AUTOMATION=off switches the whole thing off (the dashboard still shows the cards; nothing is ever called by itself). */
export const automationOff = (
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean => env.HOUSEY_AUTOMATION?.trim().toLowerCase() === 'off';
