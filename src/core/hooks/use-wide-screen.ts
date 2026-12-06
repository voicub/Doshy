'use client';
import { useSyncExternalStore } from 'react';
import { sharedMediaQuery, type SharedMediaQuery } from '@/core/utils/shared-media-query.utils';

/** From this width the House now card may stay pinned open beside the scene; below it opens on demand from the glance numbers. */
export const WIDE_QUERY = '(min-width: 1600px)';

let query: SharedMediaQuery | undefined;
const wide = () => (query ??= sharedMediaQuery(WIDE_QUERY));

/** True on a screen at least 1600 px wide (false on the server and before the first paint). */
export default function useWideScreen(): boolean {
  return useSyncExternalStore(
    (onChange) => wide().subscribe(onChange),
    () => wide().get(),
    () => false,
  );
}
