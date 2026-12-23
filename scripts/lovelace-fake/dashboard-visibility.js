// Home Assistant's `visibility` conditions for the preview page: screen (a real matchMedia against the real viewport), state, numeric_state, and, or, not. A condition kind this
// does not know shows the card (Home Assistant's user, time and location conditions have no meaning on a synthetic page).

const asList = (v) => (Array.isArray(v) ? v : [v]);

/** True when one condition holds for these states. */
export function holds(cond, states) {
  switch (cond.condition) {
    case 'screen':
      return window.matchMedia(cond.media_query).matches;
    case 'state': {
      const now = states[cond.entity]?.state;
      if (cond.state !== undefined) return asList(cond.state).map(String).includes(now);
      if (cond.state_not !== undefined) return !asList(cond.state_not).map(String).includes(now);
      return true;
    }
    case 'numeric_state': {
      const v = Number(states[cond.entity]?.state);
      if (Number.isNaN(v)) return false;
      return (
        (cond.above === undefined || v > Number(cond.above)) &&
        (cond.below === undefined || v < Number(cond.below))
      );
    }
    case 'and':
      return (cond.conditions ?? []).every((c) => holds(c, states));
    case 'or':
      return (cond.conditions ?? []).some((c) => holds(c, states));
    case 'not':
      return !(cond.conditions ?? []).every((c) => holds(c, states));
    default:
      return true;
  }
}

/** A card or section is shown when it has no `visibility`, or every condition of it holds. */
export const visible = (node, states) => (node.visibility ?? []).every((c) => holds(c, states));
