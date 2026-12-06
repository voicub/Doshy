'use client';
import { openSettings } from '@/core/lib/settings-ui.utils';
import './display-hint.css';

/** One line for small screens, to put at the foot of a settings list: points to Settings. */
export default function DisplayHint() {
  return (
    <p className="hint dp-hint">
      Running on a small screen?{' '}
      <button type="button" className="dp-link" onClick={() => openSettings('screen')}>
        Open Settings
      </button>
    </p>
  );
}
