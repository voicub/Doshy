import { useEffect } from 'react';
import { onGuestPage } from '@/core/lib/guest-mode.utils';
import { appPathname } from '@/core/utils/base-path.utils';
import { parseEmbed } from '@/core/utils/embed.utils';
import { parseKiosk } from '@/features/mobile/domain/mobile-layout.utils';
import { useMobileConfigUi } from '@/features/mobile/application/mobile-config-ui.store';

const HOLD_MS = 700;
const SLOP_PX = 8;
const SKIP = 'button,a,input,select,textarea,[role=slider],[data-no-edit]';

/** The dashboard id of a viewer address (`/m/12`), else null. */
const idOfPath = (): number | null => {
  const m = /^\/m\/(\d+)/.exec(appPathname());
  return m ? Number(m[1]) : null;
};

/**
 * Holding a card of the viewer for 700 ms (less than 8 px of movement) opens the in-place edit mode. It lives outside the editor on purpose: the editor is only
 * downloaded when it is asked for. Not on a guest page, an embedded or kiosk dashboard, nor on a control inside a card.
 */
export function useEditLongPress(dashboardId?: number) {
  useEffect(() => {
    const id = dashboardId ?? idOfPath();
    if (id === null || onGuestPage()) return;
    if (parseEmbed(location.search).embed || parseKiosk(location.search).kiosk) return;
    let timer = 0;
    let x = 0;
    let y = 0;
    const stop = () => window.clearTimeout(timer);
    const swallow = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
    };
    const fire = () => {
      useMobileConfigUi.getState().show({ do: 'inplace', id });
      // the release that ends the hold must not tap the card or open the browser's menu
      window.addEventListener('click', swallow, true);
      window.addEventListener('contextmenu', swallow, true);
      window.setTimeout(() => {
        window.removeEventListener('click', swallow, true);
        window.removeEventListener('contextmenu', swallow, true);
      }, 600);
    };
    const down = (e: PointerEvent) => {
      stop();
      const t = e.target;
      if (!(t instanceof Element) || e.button > 0 || useMobileConfigUi.getState().intent) return;
      if (!t.closest('.mv-card') || t.closest(SKIP)) return;
      x = e.clientX;
      y = e.clientY;
      timer = window.setTimeout(fire, HOLD_MS);
    };
    const move = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - x, e.clientY - y) > SLOP_PX) stop();
    };
    window.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
    return () => {
      stop();
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
    };
  }, [dashboardId]);
}
