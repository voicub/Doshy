// One MediaQueryList and one listener per query for the whole page, however many components read it (the reduced-motion hook is read by every item, label and layer of the scene:
// a list and a listener each was hundreds of listeners and an allocation on every render). Shaped for useSyncExternalStore.
export type SharedMediaQuery = {
  get: () => boolean;
  subscribe: (onChange: () => void) => () => void;
};

export function sharedMediaQuery(
  query: string,
  match: (query: string) => MediaQueryList = (q) => window.matchMedia(q),
): SharedMediaQuery {
  let list: MediaQueryList | undefined;
  const current = () => (list ??= match(query));
  const subscribers = new Set<() => void>();
  const notify = () => subscribers.forEach((onChange) => onChange());
  return {
    get: () => current().matches,
    subscribe(onChange) {
      if (subscribers.size === 0) current().addEventListener('change', notify);
      subscribers.add(onChange);
      return () => {
        subscribers.delete(onChange);
        if (subscribers.size === 0) current().removeEventListener('change', notify);
      };
    },
  };
}
