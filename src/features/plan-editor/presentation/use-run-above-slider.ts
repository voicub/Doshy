import { useEffect, useRef, useState } from 'react';

const MAX_W = 3000; // right end of the slider; the scale is logarithmic so 5 W and 2 kW are both easy to set
const SAVE_DELAY_MS = 300;
export const toPos = (w: number) => (100 * Math.log(Math.max(1, w))) / Math.log(MAX_W);
const toWattsAt = (p: number) => Math.round(MAX_W ** (p / 100));
/** The slider shows the drag at once and saves a moment after the user pauses (one undo step, not one per pixel). */
export function useRunAboveSlider(saved: number, save: (w: number) => void) {
  const [local, setLocal] = useState<number | null>(null);
  const timer = useRef<number>(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const drag = (p: number) => {
    const w = toWattsAt(p);
    setLocal(w);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      save(w);
      setLocal(null);
    }, SAVE_DELAY_MS);
  };
  return { shown: local ?? saved, drag };
}
