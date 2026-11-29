import { currentHome } from '@/core/services/home-assistant/ha-home.utils';
import { useItemFocus } from '@/features/devices/application/item-focus.store';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { useInbox } from '@/features/alerts/application/inbox.store';
import { changedEntities, changedSentence } from '@/features/assist/domain/assist.utils';
import { useStore } from '@/features/plans/application/plans.store';

const WATCH_MS = 10_000;
const PULSE_STEP_MS = 1600;

/**
 * After an answer: observes the normal state polls (including delayed device updates) for 10 seconds and, for what differs from `before`, shows the toast
 * "Home Assistant changed: ..." and pulses the devices on the model. Never infers a change from the spoken answer alone. Stops when the home changes.
 */
export function watchAssistChanges(
  home: string | null,
  before: Readonly<Record<string, HAState>>,
): void {
  const seen = new Set<string>();
  let stop = () => {};
  const publish = () => {
    if (currentHome() !== home) return stop();
    const { states, plan } = useStore.getState();
    const fresh = changedEntities(before, states).filter((entity) => !seen.has(entity));
    if (!fresh.length) return;
    fresh.forEach((entity) => seen.add(entity));
    const names = [...seen].map((entity) => states[entity]?.attributes.friendly_name ?? entity);
    useInbox.setState({
      toast: {
        id: `assist:${Date.now()}`,
        title: 'Home Assistant Assist',
        message: changedSentence(names),
        created_at: new Date().toISOString(),
      },
    });
    fresh.forEach((entity, i) => {
      const item = plan.items.find((it) => it.entity === entity);
      if (item)
        setTimeout(() => {
          if (currentHome() === home) useItemFocus.getState().pulseItem(item.id);
        }, i * PULSE_STEP_MS);
    });
  };
  stop = useStore.subscribe(publish);
  publish();
  setTimeout(stop, WATCH_MS);
  void useStore.getState().refreshStates();
}
