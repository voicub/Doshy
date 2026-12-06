import { domainOf, type HAState } from '@/features/devices/domain/ha-state.model';

type States = Record<string, HAState>;
export type Flip = { from: string; to: string };
export type Pending = { to: string; until: number };

/** Domains whose toggle flips between exactly `on` and `off`; every other domain waits for the server. */
const FLIPPABLE = ['light', 'switch', 'input_boolean', 'fan', 'automation', 'humidifier', 'remote'];
const OPPOSITE: Record<string, string> = { on: 'off', off: 'on' };

/** The states with every flippable entity of `ids` shown in its opposite state. `next` is `states` itself when nothing flips. */
export function flipStates(states: States, ids: string[]) {
  const flipped: Record<string, Flip> = {};
  let next = states;
  for (const id of ids) {
    const st = states[id];
    const to = st && FLIPPABLE.includes(domainOf(id)) ? OPPOSITE[st.state] : undefined;
    if (!st || !to) continue;
    if (next === states) next = { ...states };
    next[id] = { ...st, state: to };
    flipped[id] = { from: st.state, to };
  }
  return { next, flipped };
}

/** Puts the old state back, only where nothing has changed the entity since the flip. */
export function revertFlips(states: States, flipped: Record<string, Flip>): States {
  let next = states;
  for (const [id, { from, to }] of Object.entries(flipped)) {
    const st = states[id];
    if (!st || st.state !== to) continue;
    if (next === states) next = { ...states };
    next[id] = { ...st, state: from };
  }
  return next;
}

/** Re-applies flips the server has not confirmed yet; drops those it confirmed or that ran out of time. */
export function holdFlips(next: States, pending: Record<string, Pending>, now: number) {
  const kept: Record<string, Pending> = {};
  let states = next;
  for (const [id, p] of Object.entries(pending)) {
    const st = next[id];
    if (!st || p.until <= now || st.state === p.to) continue;
    kept[id] = p;
    if (states === next) states = { ...next };
    states[id] = { ...st, state: p.to };
  }
  return { states, pending: kept };
}

const NOUNS: Record<string, [string, string]> = {
  light: ['light', 'lights'],
  switch: ['switch', 'switches'],
  fan: ['fan', 'fans'],
};

/** "Could not reach Home Assistant. Tried 3 lights." The noun is the shared kind, or "device" when the kinds differ. */
export function toggleFailureText(ids: string[], states: States) {
  const kinds = new Set(ids.map((id) => domainOf(states[id]?.entity_id ?? id)));
  const [one, many] = (kinds.size === 1 && NOUNS[[...kinds][0]]) || ['device', 'devices'];
  return `Could not reach Home Assistant. Tried ${ids.length} ${ids.length === 1 ? one : many}.`;
}
