import type {
  ElementStyle,
  RuleConfig,
  RuleOperator,
  RuleValue,
} from '@/features/lovelace/domain/lovelace-config.model';
import { numberOf } from '@/features/lovelace/domain/lovelace-entity.utils';
import type { HassEntity, HassStates } from '@/features/lovelace/domain/lovelace-hass.model';

// Style rules: "if this entity's state (or attribute) meets a test, style these fields". A rule table is a plain list in the card's config (`rules:`), evaluated against `hass.states`
// on every update; the matching rules' styles are merged over the element's own style, later rules winning. Pure.

const asNumber = (v: unknown): number | null => {
  if (typeof v === 'boolean' || v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
const asText = (v: unknown): string =>
  String(v ?? '')
    .trim()
    .toLowerCase();

/** One test of a value against the rule's `value` (and `value2`). Numbers compare as numbers when both sides read as numbers, else as lower case text. */
export function compareValue(
  op: RuleOperator,
  actual: unknown,
  value: RuleValue | RuleValue[] | undefined,
  value2?: number,
): boolean {
  if (op === 'in') {
    const list = Array.isArray(value) ? value : String(value ?? '').split(',');
    return list.some((v) => asText(v) === asText(actual));
  }
  if (op === 'contains')
    return asText(actual).includes(asText(Array.isArray(value) ? value[0] : value));
  const a = asNumber(actual);
  const lo = asNumber(Array.isArray(value) ? value[0] : value);
  if (op === 'between') {
    const hi = asNumber(value2);
    return (
      a !== null && lo !== null && hi !== null && a >= Math.min(lo, hi) && a <= Math.max(lo, hi)
    );
  }
  if (op === '=' || op === '!=') {
    const target = Array.isArray(value) ? value[0] : value;
    const eq = a !== null && lo !== null ? a === lo : asText(actual) === asText(target);
    return op === '=' ? eq : !eq;
  }
  if (a === null || lo === null) return false;
  return op === '<' ? a < lo : op === '>' ? a > lo : op === '<=' ? a <= lo : a >= lo;
}

/** Does the rule hold now? A rule on an entity that does not exist never holds. */
export function ruleHolds(rule: RuleConfig, states: HassStates, own?: HassEntity): boolean {
  const st = rule.entity ? states[rule.entity] : own;
  if (!st) return false;
  const actual = rule.attribute ? st.attributes[rule.attribute] : st.state;
  return compareValue(rule.operator ?? '=', actual, rule.value, rule.value2);
}

/** The rules whose test holds, in order. */
export const matchingRules = (
  rules: readonly RuleConfig[] | undefined,
  states: HassStates,
  own?: HassEntity,
): RuleConfig[] => (rules ?? []).filter((r) => ruleHolds(r, states, own));

/** What the matching rules say about one element (`card` for the card itself): their styles merged in order, `*` rules first. */
export function ruleStyle(matching: readonly RuleConfig[], element: string): ElementStyle {
  const out: Record<string, unknown> = {};
  for (const wildcard of [true, false])
    for (const r of matching) {
      const target = r.element ?? 'card';
      if (wildcard ? target !== '*' : target !== element) continue;
      for (const [k, v] of Object.entries(r.style ?? {}))
        if (v !== undefined && v !== '') out[k] = v;
    }
  return out as ElementStyle;
}

/** `numberOf` of the rule's entity: a convenience for cards that colour a number by its own value. */
export const ruleNumber = (rule: RuleConfig, states: HassStates, own?: HassEntity): number | null =>
  numberOf(rule.entity ? states[rule.entity] : own, rule.attribute);
