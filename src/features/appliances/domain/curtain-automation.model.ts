import { isRecord } from '@/core/utils/guards.utils';
import type { Memory, Rule } from './curtain-auto.utils';
import { MAX_CURTAINS, MAX_WHY } from './curtain-automation.constants';

/** What the dashboard shows as "the last automatic action" of a curtain. `skip` = the rule looked and left it alone for a reason worth saying. */
export type CurtainLastAction = { at: number; action: 'close' | 'open' | 'skip'; why: string };
type Entry = { memory: Memory; last?: CurtainLastAction };
export type CurtainAutoStore = { items: Record<string, Entry> };
/** A window curtain of the home plan with a linked sun-blocking cover and the dawn rule on. */
export type AutomationCurtain = { id: string; entity: string; rule: Rule };
/** The curtains of the home plan as last read. `id` is part of the key: making another plan the home plan must not reuse the old plan's curtains when both happen to be at the same revision. */
export type CurtainCache = { id: number | null; rev: number | null; curtains: AutomationCurtain[] };
export const emptyCurtainCache = (): CurtainCache => ({ id: null, rev: null, curtains: [] });

/** What GET /api/automation/curtains says. `running` is false until the dashboard server has been restarted after the rule was installed, when HOUSEY_AUTOMATION=off, or without Home Assistant. */
export type CurtainAutomationStatus = {
  items: Record<string, CurtainLastAction>;
  running: boolean;
  off: boolean;
  haConfigured: boolean;
};

const emptyStore = (): CurtainAutoStore => ({ items: {} });

/** The stored memory and last actions (empty when there are none or the row is damaged: the rule then starts fresh, which never acts by itself). */
export function parseCurtainStore(text: string | undefined): CurtainAutoStore {
  try {
    const v: unknown = text === undefined ? null : JSON.parse(text);
    if (isRecord(v) && isRecord(v.items) && !Array.isArray(v.items))
      return { items: { ...v.items } as CurtainAutoStore['items'] };
  } catch {
    /* fall through */
  }
  return emptyStore();
}

/** Keep only the curtains that are still in the plan, and keep every text short. */
export function trimCurtainStore(store: CurtainAutoStore, keep: string[]): CurtainAutoStore {
  const items: CurtainAutoStore['items'] = {};
  for (const id of keep.slice(0, MAX_CURTAINS)) {
    const e = store.items[id];
    if (e)
      items[id] = e.last ? { ...e, last: { ...e.last, why: e.last.why.slice(0, MAX_WHY) } } : e;
  }
  return { items };
}

/** The last automatic action per curtain, for GET /api/automation/curtains. */
export function lastActionsOf(store: CurtainAutoStore): Record<string, CurtainLastAction> {
  const out: Record<string, CurtainLastAction> = {};
  for (const [id, e] of Object.entries(store.items))
    if (e && typeof e === 'object' && e.last && typeof e.last.at === 'number') out[id] = e.last;
  return out;
}

/** One note out of a payload entry; anything that is not shaped like a note is none. */
function lastActionOf(note: unknown): CurtainLastAction | undefined {
  if (!isRecord(note) || typeof note.at !== 'number' || typeof note.why !== 'string')
    return undefined;
  const { action } = note;
  return action === 'close' || action === 'open' || action === 'skip'
    ? { at: note.at, action, why: note.why }
    : undefined;
}

/** The server's own JSON, checked: the top level must have the four fields, an item that is not shaped like a note is left out. Undefined for anything else. */
export function parseCurtainStatus(payload: unknown): CurtainAutomationStatus | undefined {
  if (!isRecord(payload) || !isRecord(payload.items)) return undefined;
  const { running, off, haConfigured } = payload;
  if (typeof running !== 'boolean' || typeof off !== 'boolean' || typeof haConfigured !== 'boolean')
    return undefined;
  const items: Record<string, CurtainLastAction> = {};
  for (const [id, note] of Object.entries(payload.items)) {
    const last = lastActionOf(note);
    if (last) items[id] = last;
  }
  return { items, running, off, haConfigured };
}
