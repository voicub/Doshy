'use client';
import { useEffect } from 'react';
import { useCityState } from './site-city.store';
import { useSiteState } from './site.store';

/**
 * Keeps the surroundings loading while the app is open: starts the site store and the city model store listening to the plan, Home Assistant and the graphics tier,
 * and stops them on unmount. Mounted once by every shell that shows the plan or the 3D scene (Dashboard, EmbedDashboard, GuestScene): the stores are used by both
 * views (the plan's underlay, the scene's surroundings, the pressure and daylight readings), so they cannot wait for the 3D scene to mount.
 */
export function useSiteSession(): void {
  useEffect(() => {
    useSiteState.getState().actions.init();
    useCityState.getState().actions.init();
    return () => {
      useSiteState.getState().actions.destroy();
      useCityState.getState().actions.destroy();
    };
  }, []);
}
