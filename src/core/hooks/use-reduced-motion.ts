import { useSyncExternalStore } from 'react';
import { sharedMediaQuery } from '@/core/utils/shared-media-query.utils';

const reduced = sharedMediaQuery('(prefers-reduced-motion: reduce)');

/** True while the user asks for reduced motion. Live: flipping the OS setting updates mounted components. */
export const useReducedMotion = (): boolean =>
  useSyncExternalStore(reduced.subscribe, reduced.get, () => false);
