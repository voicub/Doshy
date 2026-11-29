'use client';
import { createContext, useContext } from 'react';
import type { MobileCard } from '@/features/mobile/domain/mobile-dashboard.model';
import type { Home } from '@/features/mobile/domain/mobile-view.utils';

/** What every card body gets. */
export type CardProps = { card: MobileCard };

/** What every card of a mobile dashboard shares: the live home, and the few things a tap can do besides toggling (src/features/mobile/presentation, docs/mobile.md). */
export type MobileCtx = {
  /** The configurator's preview: cards look live but nothing is sent, nothing opens and no page changes. */
  preview: boolean;
  home: Home;
  planId: number | null;
  /** Open the device card of an entity (the existing camera, thermostat, player or device card). */
  openDevice: (entity: string) => void;
  /** A shortcut target token (`home`, `map`, `room:<id>`, `mobile:<id>`, see parseShortcut). */
  go: (token: string) => void;
};

export const MobileContext = createContext<MobileCtx | null>(null);

export function useMobile(): MobileCtx {
  const ctx = useContext(MobileContext);
  if (!ctx) throw new Error('A mobile card was drawn outside MobileGrid.');
  return ctx;
}
