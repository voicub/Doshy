'use client';
import dynamic from 'next/dynamic';
import PanelLoading from '@/core/components/ui/panel-loading';
import { useArrivalUi } from '@/features/arrival/application/arrival-ui.store';

const ArrivalSheet = dynamic(() => import('@/features/arrival/presentation/arrival-sheet.sheet'), {
  loading: () => <PanelLoading title="Arrival and leaving" />,
});

/** Shows the arrival and departure sheet when something asked for it (the palette, the Scenes panel); it loads the first time. */
export default function ArrivalHost() {
  const visible = useArrivalUi((s) => s.visible);
  return visible ? <ArrivalSheet /> : null;
}
