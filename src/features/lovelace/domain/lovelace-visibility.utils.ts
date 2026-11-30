import type { ConditionConfig } from '@/features/lovelace/domain/lovelace-config.model';
import { numberOf } from '@/features/lovelace/domain/lovelace-entity.utils';
import type { HassStates, HassUser } from '@/features/lovelace/domain/lovelace-hass.model';

// Home Assistant's `visibility:` semantics for a card or an element: a list of conditions, ALL of which must hold (an empty or missing list shows the card). `state`, `numeric_state`,
// `screen`, `user`, and the nesting `and`, `or`, `not`. A condition that cannot be evaluated (entity missing) is false, as in Home Assistant. Pure.

export type ConditionContext = {
  states: HassStates;
  user?: HassUser;
  /** `window.matchMedia(q).matches`, injected so this stays pure */ media: (query: string) => boolean;
};

const list = (v: string | string[] | undefined): string[] | null => (v === undefined ? null : Array.isArray(v) ? v : [v]);

/** `users` as a list, or the comma separated text the visual editor writes. */
const userList = (v: string[] | string | undefined): string[] =>
  Array.isArray(v)
    ? v
    : String(v ?? '')
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);

function limit(v: number | string | undefined, states: HassStates): number | null {
  if (v === undefined || v === '') return null;
  if (typeof v === 'number') return v;
  const n = Number(v);
  return Number.isFinite(n) ? n : numberOf(states[v]); // an entity id as the limit, as Home Assistant allows
}

export function conditionMet(c: ConditionConfig, ctx: ConditionContext): boolean {
  switch (c.condition) {
    case 'state': {
      const st = c.entity ? ctx.states[c.entity] : undefined;
      if (!st) return false;
      const actual = String(c.attribute ? st.attributes[c.attribute] : st.state);
      const is = list(c.state);
      const not = list(c.state_not);
      return (is ? is.map(String).includes(actual) : true) && (not ? !not.map(String).includes(actual) : true);
    }
    case 'numeric_state': {
      const n = numberOf(c.entity ? ctx.states[c.entity] : undefined, c.attribute);
      if (n === null) return false;
      const above = limit(c.above, ctx.states);
      const below = limit(c.below, ctx.states);
      return (above === null || n > above) && (below === null || n < below);
    }
    case 'screen':
      return !!c.media_query && ctx.media(c.media_query);
    case 'user':
      return !!ctx.user && userList(c.users).includes(ctx.user.id);
    case 'and':
      return (c.conditions ?? []).every((x) => conditionMet(x, ctx));
    case 'or':
      return (c.conditions ?? []).some((x) => conditionMet(x, ctx));
    case 'not':
      return !(c.conditions ?? []).some((x) => conditionMet(x, ctx)); // none of them holds, as the core `not` condition
    default:
      return true;
  }
}

/** Every condition holds (no conditions: shown). */
export const conditionsMet = (conds: readonly ConditionConfig[] | undefined, ctx: ConditionContext): boolean => (conds ?? []).every((c) => conditionMet(c, ctx));

/** The entity ids a condition list reads, so a card knows which state changes matter. */
export function conditionEntities(conds: readonly ConditionConfig[] | undefined): string[] {
  const out: string[] = [];
  const walk = (cs: readonly ConditionConfig[] | undefined) =>
    cs?.forEach((c) => {
      if (c.entity) out.push(c.entity);
      walk(c.conditions);
    });
  walk(conds);
  return out;
}
