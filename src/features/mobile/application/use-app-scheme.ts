'use client';
import { useSyncExternalStore } from 'react';

/** True while the app theme is a light one: the `data-scheme` that the theme boot script and `ThemeClass` keep on `<html>`. */
const light = () => document.documentElement.dataset.scheme === 'light';
const subscribe = (cb: () => void) => {
  const watch = new MutationObserver(cb);
  watch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-scheme'] });
  return () => watch.disconnect();
};

/** Whether the app is in a light theme right now (live): the Look studio draws its samples in the scheme the viewer will use. */
export const useAppScheme = (): boolean => useSyncExternalStore(subscribe, light, () => false);
