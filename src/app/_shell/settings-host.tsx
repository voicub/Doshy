'use client';
import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import {
  OPEN_SETTINGS_EVENT,
  sectionOfEvent,
  type SettingsSection,
} from '@/core/lib/settings-ui.utils';
import Skeleton from '@/core/components/ui/skeleton';
import './settings-host.css';

// The list loads when it is first asked for: the kiosk that never opens it never downloads the Graphics, Data and wall display controls.
const SettingsPanel = dynamic(() => import('./settings-panel'), {
  loading: () => (
    <div className="set-scrim">
      <div className="hud brackets set set-loading" aria-busy="true">
        <Skeleton label="Loading settings" lines={6} />
      </div>
    </div>
  ),
});

/** Mounted once in the dashboard: shows Settings when something asks for it (`openSettings`, or the `housey:settings` window event). `onHomes` opens the Homes manager. */
export default function SettingsHost({ onHomes }: { onHomes: () => void }) {
  const [open, setOpen] = useState<{ section: SettingsSection | null; n: number } | null>(null);
  useEffect(() => {
    const on = (e: Event) => setOpen((o) => ({ section: sectionOfEvent(e), n: (o?.n ?? 0) + 1 }));
    window.addEventListener(OPEN_SETTINGS_EVENT, on);
    return () => window.removeEventListener(OPEN_SETTINGS_EVENT, on);
  }, []);
  return open ? (
    <SettingsPanel
      key={open.n}
      section={open.section}
      onClose={() => setOpen(null)}
      onHomes={onHomes}
    />
  ) : null;
}
