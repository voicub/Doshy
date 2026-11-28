'use client';
import { useNow } from '@/core/hooks/use-now';

const MINUTE_MS = 60_000;

/** The current time, refreshed once a minute (greetings, "5 min ago", which hour is next). */
export const useNowTick = (): number => useNow(MINUTE_MS);
