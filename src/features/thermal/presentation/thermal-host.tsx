'use client';
import dynamic from 'next/dynamic';
import PanelLoading from '@/core/components/ui/panel-loading';
import { useStore } from '@/features/plans/application/plans.store';
import { useThermalUi } from '@/features/thermal/application/thermal-ui.store';

const HoursPanel = dynamic(() => import('./hours-panel'), {
  loading: () => <PanelLoading title="Hours by day" />,
});
const WhyPanel = dynamic(() => import('./why-panel'), {
  loading: () => <PanelLoading title="Why was it cold?" />,
});
const OverheatPanel = dynamic(() => import('./overheat-panel'), {
  loading: () => <PanelLoading title="Overheating" />,
});

/**
 * The panels of the thermal layers (hours by day, why was it cold, overheating): shown in the Live view when a layer's controls or the command palette asked for one,
 * loaded the first time. Never in cinema mode. Only one is open at a time.
 */
export default function ThermalHost() {
  const panel = useThermalUi((s) => s.panel);
  const close = useThermalUi((s) => s.close);
  const live = useStore((s) => s.view === 'live' && !s.cinema);
  if (!live || !panel) return null;
  if (panel === 'hours') return <HoursPanel onClose={close} />;
  if (panel === 'why') return <WhyPanel onClose={close} />;
  return <OverheatPanel onClose={close} />;
}
