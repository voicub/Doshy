'use client';
import dynamic from 'next/dynamic';
import PanelLoading from '@/core/components/ui/panel-loading';
import { useSkyChartUi } from '@/features/sky/application/sky-chart-ui.store';
const SkyChart = dynamic(() => import('./sky-chart'), {
  ssr: false,
  loading: () => <PanelLoading title="Tonight's sky" side="right" />,
});
export default function SkyChartHost() {
  const open = useSkyChartUi((s) => s.open);
  return open ? <SkyChart onClose={() => useSkyChartUi.getState().close()} /> : null;
}
