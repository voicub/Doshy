import { create } from 'zustand';

/** The black veil over the picture while the lift ride cuts between places: how dark it should be (0 to 1) and how long to take getting there (ms). The ride sets it at the moments it changes; CSS does the easing. */
export const useWalkFade = create<{ dark: number; ms: number }>(() => ({ dark: 0, ms: 0 }));

export const setWalkFade = (dark: number, ms: number): void => useWalkFade.setState({ dark, ms });
