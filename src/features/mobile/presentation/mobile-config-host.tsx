'use client';
import dynamic from 'next/dynamic';
import { createPortal } from 'react-dom';
import { useMobileConfigUi } from '@/features/mobile/application/mobile-config-ui.store';
import { useEditLongPress } from '@/features/mobile/application/use-edit-long-press';

const MobileConfig = dynamic(() => import('./mobile-config'), { ssr: false });
const MobileEditMode = dynamic(() => import('./mobile-edit-mode'), { ssr: false });

/**
 * The configurator, or the in-place edit mode of the viewer, loads the first time it is opened (the kiosk never downloads it). `dashboardId` is the viewer's
 * dashboard: holding a card of it opens the edit mode (without it the id is read from the `/m/<id>` address).
 */
export default function MobileConfigHost({ dashboardId }: { dashboardId?: number }) {
  const intent = useMobileConfigUi((s) => s.intent);
  const n = useMobileConfigUi((s) => s.n);
  const close = useMobileConfigUi((s) => s.close);
  useEditLongPress(dashboardId);
  if (!intent) return null;
  // Drawn under <body>, not inside the viewer: the viewer root carries the dashboard's look (it re-colours the theme tokens), which must not tint the editor's own screens.
  return createPortal(
    intent.do === 'inplace' ? (
      <MobileEditMode key={n} id={intent.id} onClose={close} />
    ) : (
      <MobileConfig key={n} intent={intent} onClose={close} />
    ),
    document.body,
  );
}
