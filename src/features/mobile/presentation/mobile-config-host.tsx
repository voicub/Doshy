'use client';
import dynamic from 'next/dynamic';
import { useMobileConfigUi } from '@/features/mobile/application/mobile-config-ui.store';

const MobileConfig = dynamic(() => import('./mobile-config'), { ssr: false });

/** The configurator loads the first time it is opened (the kiosk never downloads it). */
export default function MobileConfigHost() {
  const intent = useMobileConfigUi((s) => s.intent);
  const n = useMobileConfigUi((s) => s.n);
  const close = useMobileConfigUi((s) => s.close);
  if (!intent) return null;
  return <MobileConfig key={n} intent={intent} onClose={close} />;
}
