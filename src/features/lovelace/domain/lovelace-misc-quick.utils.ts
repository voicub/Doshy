import { isRecord } from '@/core/utils/guards.utils';
import type { ActionConfig, ElementConfig } from '@/features/lovelace/domain/lovelace-config.model';
import { domainOf, isOn } from '@/features/lovelace/domain/lovelace-entity.utils';
import type { HassEntity } from '@/features/lovelace/domain/lovelace-hass.model';

// The rows of doshy-quick: normalising the config and turning each row's own actions, haptic and confirmation into element settings the card base understands. Pure.

export type QuickItem = {
  entity?: string;
  name?: string;
  icon?: string;
  color?: string;
  /** text under the name (a template); empty: the entity state */ state?: string;
  confirm?: boolean;
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
};

/** The rows of `items:`; a bare string is an entity id. Rows with neither an entity nor an action are dropped (nothing to press). */
export function quickItems(list: unknown): QuickItem[] {
  if (!Array.isArray(list)) return [];
  return list.flatMap((r: unknown): QuickItem[] => {
    if (typeof r === 'string') return [{ entity: r }];
    if (!isRecord(r)) return [];
    const item = r as QuickItem;
    return item.entity || item.tap_action || item.hold_action || item.double_tap_action
      ? [item]
      : [];
  });
}

export const rowElementId = (index: number): string => `row-${index}`;

const withConfirm = (a: ActionConfig | undefined, confirm: boolean): ActionConfig | undefined =>
  a && confirm && a.action !== 'none' && a.confirmation === undefined
    ? { ...a, confirmation: true }
    : a;

/** Element settings `row-N` carrying the actions of row N: its own tap, else toggle (an entity row) or nothing; hold, else more-info; confirmation when asked for. */
export function quickElements(
  items: readonly QuickItem[],
  confirmAll: boolean,
): Record<string, ElementConfig> {
  return Object.fromEntries(
    items.map((it, i) => {
      const confirm = it.confirm ?? confirmAll;
      const tap = it.tap_action ?? (it.entity ? ({ action: 'toggle' } as ActionConfig) : undefined);
      const hold =
        it.hold_action ?? (it.entity ? ({ action: 'more-info' } as ActionConfig) : undefined);
      const out: ElementConfig = {};
      const t = withConfirm(tap, confirm);
      if (t) out.tap_action = t;
      if (hold) out.hold_action = hold;
      if (it.double_tap_action) out.double_tap_action = it.double_tap_action;
      return [rowElementId(i), out];
    }),
  );
}

const NEVER_ACTIVE = ['scene', 'button', 'input_button', 'event'];
/** Does the tile glow? On, open, playing... but never a scene or a button (their state is a time stamp, not on or off). */
export const isActive = (st: HassEntity | undefined): boolean =>
  !!st && !NEVER_ACTIVE.includes(domainOf(st.entity_id)) && isOn(st);
