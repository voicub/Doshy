'use client';
import dynamic from 'next/dynamic';
import { useVp } from '@/core/hooks/use-vp';
import { saverMs } from '@/core/lib/display.utils';
import { useDisplay } from '@/core/lib/display.store';

// The screensaver pulls the plan, calendar and climate code: it loads only where the screensaver is set up (its chunk is fetched at start then, so an offline kiosk still has it when the idle time comes) or showing.
const Screensaver = dynamic(() => import('@/features/wall-display/presentation/screensaver'), {
  ssr: false,
  loading: () => null,
});

export default function ScreensaverLazy() {
  const { kiosk } = useVp();
  const wanted = useDisplay((s) => s.idle || saverMs(s, kiosk) > 0);
  return wanted ? <Screensaver /> : null;
}
