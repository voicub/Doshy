'use client';
import BootSplash from './boot-splash';
import { useSceneHold } from './use-scene-hold';

/**
 * The loading splash, kept up over the dashboard until the home looks finished: the plan is loaded and the imported models its pieces in view use (and their skin pictures) are
 * loaded, warmed and drawn, so the first thing seen is the real models and not grey stand-ins popping in (docs/performance-load.md, "The splash waits for the models"). It is the
 * same `BootSplash` the page showed while the code downloaded, so nothing changes under the eye when this takes over; it fades out (no fade under reduced motion or on Eco) and is removed.
 * An embedded card has its own wait (embed-dashboard.tsx). Mounted last in the dashboard, so it covers the strip and the bar as well.
 */
export default function SplashHold() {
  const hold = useSceneHold(false);
  return hold === 'gone' ? null : <BootSplash leaving={hold === 'leaving'} />;
}
