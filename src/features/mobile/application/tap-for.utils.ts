'use client';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { actionOf, isShut, nameOf, stateWords } from '@/features/mobile/domain/mobile-view.utils';
import { coverDo, runHaScene, toggle } from './mobile-actions.store';

/** What a tap on a device does by what it is (switch, open or close, run, or open its card), and the sentence a screen reader hears. One place, so a tile and a table row act alike. */
export function tapFor(
  id: string,
  st: HAState | undefined,
  openDevice: (entity: string) => void,
): { label: string; run: () => void } {
  const name = nameOf(id, st ? { [id]: st } : {});
  const words = stateWords(st);
  switch (actionOf(id)) {
    case 'toggle':
      return {
        label: `${name}, ${words}. Switch ${st?.state === 'on' ? 'off' : 'on'}`,
        run: () => toggle(id),
      };
    case 'cover':
      return {
        label: `${name}, ${words}. ${isShut(st) ? 'Open' : 'Close'} it`,
        run: () => coverDo(id, isShut(st) ? 'open_cover' : 'close_cover'),
      };
    case 'scene':
      return { label: `Run ${name}`, run: () => void runHaScene(id) };
    case 'none':
      return { label: `${name}: ${words}. Open details`, run: () => openDevice(id) };
  }
}
