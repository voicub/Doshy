'use client';
import { createContext, useContext } from 'react';
import type { MobileCard } from '@/features/mobile/domain/mobile-dashboard.model';
import type { ResolvedLook } from '@/features/mobile/domain/mobile-look-resolve.utils';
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

/** The look the dashboard is drawn in (resolved for the scheme and tier of this screen): card frames, the nav and the backdrop read it. A separate context, so a card that only needs the home does not redraw when the look changes. */
export const MobileLookContext = createContext<ResolvedLook | null>(null);

export function useResolvedLook(): ResolvedLook {
  const look = useContext(MobileLookContext);
  if (!look) throw new Error('A mobile card was drawn outside MobileGrid.');
  return look;
}
