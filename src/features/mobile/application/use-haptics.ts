'use client';
import { useSyncExternalStore } from 'react';

/** The device's own choice (not the dashboard's): a short buzz on a tab change or a toggle, where the browser offers it (Android; iOS has no vibration API). On by default. */
const KEY = 'doshy.mobile.haptics';
const CHANGED = 'doshy:haptics';

const read = (): boolean => {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
};

/** A short pulse, only when allowed: the device supports it, the person has not turned it off and has not asked the system for reduced motion. Never throws. */
export function buzz(ms = 8): void {
  if (typeof navigator.vibrate !== 'function' || !read()) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  navigator.vibrate(ms);
}

export function setHaptics(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    // storage blocked (private mode): the choice lasts until the page closes
  }
  window.dispatchEvent(new Event(CHANGED));
}

const subscribe = (cb: () => void) => {
  window.addEventListener(CHANGED, cb);
  window.addEventListener('storage', cb);
  return () => {
    window.removeEventListener(CHANGED, cb);
    window.removeEventListener('storage', cb);
  };
};

/** Whether haptics are on, and whether this device has them at all (the menu hides the switch otherwise). */
export function useHaptics(): { on: boolean; supported: boolean } {
  const on = useSyncExternalStore(subscribe, read, () => true);
  return {
    on,
    supported: typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function',
  };
}
