'use client';
// React hook over src/core/services/home-assistant/ha-home.utils.ts. Kept apart so ha-home.utils.ts (imported by server-side modules) never pulls React into a server bundle.
import { useSyncExternalStore } from 'react';
import { currentHome, onHomeChange } from '@/core/services/home-assistant/ha-home.utils';

/** The connection id of the home on screen (null = main). */
export const useHomeId = (): string | null =>
  useSyncExternalStore(
    (cb) => onHomeChange(cb),
    currentHome,
    () => null,
  );
