'use client';
import { useEffect, useState } from 'react';

/**
 * Gives focus back to whatever had it before this dialog mounted. The opener is read while rendering: an `autoFocus` field (the palette) takes focus when it is committed,
 * before any effect runs, and an effect would then see the field as "what had focus".
 */
export default function useRestoreFocus() {
  const [opener] = useState(() =>
    typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null,
  );
  useEffect(
    () => () => {
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    },
    [opener],
  );
}
