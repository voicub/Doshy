import type { ActionConfig } from '@/features/lovelace/domain/lovelace-config.model';
import { domainOf } from '@/features/lovelace/domain/lovelace-entity.utils';
import type { HassEntity } from '@/features/lovelace/domain/lovelace-hass.model';

// Card actions as plain data: `tap_action`, `hold_action` and `double_tap_action` (Home Assistant's own action set plus `doshy-scene`) resolve to an ActionPlan the card runs against
// `hass` (actions.runtime.ts). Which gesture a press is, is decided here too. Pure.

export type ActionPlan =
  | { kind: 'none' }
  | { kind: 'more-info'; entity: string }
  | {
      kind: 'service';
      domain: string;
      service: string;
      data: Record<string, unknown>;
      target?: Record<string, unknown>;
    }
  | { kind: 'navigate'; path: string }
  | { kind: 'url'; url: string };
export type PlannedAction = { plan: ActionPlan; confirm?: string };

export const HOLD_MS = 500;
export const DOUBLE_TAP_MS = 260;
/** The finger or pointer may move this far (px) and still be a tap or a hold. */
export const TAP_SLOP = 10;

export type Gesture = 'tap' | 'hold' | 'double_tap' | 'drag';
/** What a press that lasted `heldMs` and moved `travelPx` was, before double taps are looked at. */
export const pressGesture = (heldMs: number, travelPx: number): Gesture =>
  travelPx > TAP_SLOP ? 'drag' : heldMs >= HOLD_MS ? 'hold' : 'tap';
/** A second tap this soon after the first (ms) is a double tap. */
export const isDoubleTap = (previousTapAt: number | null, now: number): boolean =>
  previousTapAt !== null && now - previousTapAt <= DOUBLE_TAP_MS;

/** The service Home Assistant's own toggle uses: covers, locks and valves have their own, the rest ask `homeassistant`. */
const TOGGLEABLE_DOMAINS = [
  'light',
  'switch',
  'input_boolean',
  'fan',
  'cover',
  'lock',
  'valve',
  'media_player',
  'automation',
  'humidifier',
  'climate',
  'vacuum',
  'remote',
  'water_heater',
  'siren',
  'scene',
  'script',
  'button',
  'input_button',
  'group',
  'lawn_mower',
];
/** Does a toggle make sense for this entity? Sensors and the like open their details instead. */
export const isToggleable = (entity: string): boolean =>
  TOGGLEABLE_DOMAINS.includes(domainOf(entity));

export function toggleService(entity: string, state: string): { domain: string; service: string } {
  const domain = domainOf(entity);
  const turnOn = [
    'off',
    'closed',
    'locked',
    'idle',
    'paused',
    'standby',
    'not_home',
    'disarmed',
  ].includes(state);
  if (domain === 'cover') return { domain, service: turnOn ? 'open_cover' : 'close_cover' };
  if (domain === 'valve') return { domain, service: turnOn ? 'open_valve' : 'close_valve' };
  if (domain === 'lock') return { domain, service: turnOn ? 'unlock' : 'lock' };
  if (['button', 'input_button'].includes(domain)) return { domain, service: 'press' };
  if (['scene', 'script'].includes(domain)) return { domain, service: 'turn_on' };
  if (domain === 'group')
    return { domain: 'homeassistant', service: turnOn ? 'turn_on' : 'turn_off' };
  return { domain: 'homeassistant', service: turnOn ? 'turn_on' : 'turn_off' };
}

/** Run an entity as a scene: scenes and scripts turn on, automations trigger, buttons press, anything else toggles. */
export function sceneService(entity: string): { domain: string; service: string } {
  const domain = domainOf(entity);
  if (domain === 'automation') return { domain, service: 'trigger' };
  if (domain === 'button' || domain === 'input_button') return { domain, service: 'press' };
  if (domain === 'scene' || domain === 'script') return { domain, service: 'turn_on' };
  return { domain: 'homeassistant', service: 'toggle' };
}

/** Only web and in-page addresses may be opened by a `url` action: never `javascript:`, `data:` or the like. */
export function safeUrl(raw: string | undefined): string | null {
  const u = (raw ?? '').trim();
  if (!u) return null;
  if (u.startsWith('/') && !u.startsWith('//')) return u;
  return /^https?:\/\/[^\s]+$/i.test(u) ? u : null;
}

export const isActionKind = (v: unknown): v is ActionConfig['action'] =>
  typeof v === 'string' &&
  [
    'more-info',
    'toggle',
    'perform-action',
    'call-service',
    'navigate',
    'url',
    'doshy-scene',
    'none',
  ].includes(v);

/**
 * `raw` is the config's action (or undefined), `fallback` what the element does when the config says nothing, `entity` the element's own entity.
 * A bad action (no service, no path, a `javascript:` url) resolves to `none` so it can never run something unintended.
 */
export function planAction(
  raw: ActionConfig | undefined,
  fallback: ActionConfig | undefined,
  entity: string | undefined,
  state?: HassEntity,
): PlannedAction {
  const a = raw ?? fallback;
  if (!a || !isActionKind(a.action) || a.action === 'none') return { plan: { kind: 'none' } };
  const id = a.entity ?? entity;
  const confirm = a.confirmation
    ? typeof a.confirmation === 'object' && a.confirmation.text
      ? a.confirmation.text
      : 'Are you sure?'
    : undefined;
  const out = (plan: ActionPlan): PlannedAction => ({ plan, ...(confirm ? { confirm } : {}) });
  switch (a.action) {
    case 'more-info':
      return id ? out({ kind: 'more-info', entity: id }) : { plan: { kind: 'none' } };
    case 'toggle': {
      if (!id) return { plan: { kind: 'none' } };
      if (!isToggleable(id)) return out({ kind: 'more-info', entity: id });
      const { domain, service } = toggleService(id, state?.state ?? 'off');
      return out({ kind: 'service', domain, service, data: {}, target: { entity_id: id } });
    }
    case 'doshy-scene': {
      if (!id) return { plan: { kind: 'none' } };
      const { domain, service } = sceneService(id);
      return out({ kind: 'service', domain, service, data: {}, target: { entity_id: id } });
    }
    case 'perform-action':
    case 'call-service': {
      const full = a.perform_action ?? a.service;
      const dot = full?.indexOf('.') ?? -1;
      if (!full || dot < 1 || dot === full.length - 1) return { plan: { kind: 'none' } };
      const target = a.target ?? (a.entity ? { entity_id: a.entity } : undefined);
      return out({
        kind: 'service',
        domain: full.slice(0, dot),
        service: full.slice(dot + 1),
        data: a.data ?? a.service_data ?? {},
        ...(target ? { target } : {}),
      });
    }
    case 'navigate':
      return a.navigation_path?.startsWith('/')
        ? out({ kind: 'navigate', path: a.navigation_path })
        : { plan: { kind: 'none' } };
    case 'url': {
      const url = safeUrl(a.url_path);
      return url ? out({ kind: 'url', url }) : { plan: { kind: 'none' } };
    }
    default:
      return { plan: { kind: 'none' } };
  }
}

/** Does the card react to this gesture at all? (Decides whether it needs to wait for a possible double tap before a tap fires.) */
export const hasAction = (raw: ActionConfig | undefined): boolean =>
  !!raw && isActionKind(raw.action) && raw.action !== 'none';
