'use client';
import { useEffect, useState } from 'react';
import HudPanel from '@/core/components/ui/hud-panel';
import Segmented from '@/core/components/ui/segmented';
import { useStore } from '@/features/plans/application/plans.store';
import { useTwin } from '@/features/twin-sync/application/twin.store';
import { useTwinUi, type TwinTab } from '@/features/twin-sync/application/twin-ui.store';
import type { Finding, FixAction } from '@/features/twin-sync/domain/twin-finding.model';
import TwinHealthTab from './twin-health-tab';
import TwinSyncTab from './twin-sync-tab';
import './twin.css';

const TABS: readonly TwinTab[] = ['health', 'sync'];
const TAB_LABEL: Record<TwinTab, string> = { health: 'Health', sync: 'Sync from Home Assistant' };

type Props = {
  onClose: () => void;
  onShow: (f: Finding) => void;
  onOpenMaintenance: () => void;
  onOpenHealth: () => void;
  onOpenRack?: (rackId: string) => void;
};

export default function TwinPanel({
  onClose,
  onShow,
  onOpenMaintenance,
  onOpenHealth,
  onOpenRack,
}: Props) {
  const tab = useTwinUi((s) => s.tab);
  const score = useTwin((s) => s.report?.health.score ?? null);
  const apply = useTwin((s) => s.apply);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    void useTwin.getState().load();
    useTwin.getState().recompute();
  }, []);
  const fix = (actions: FixAction[], done: string) =>
    setNote(apply(actions) ? done : 'Not possible while a replay is showing.');
  return (
    <HudPanel
      title="Twin health"
      onClose={onClose}
      meta={score === null ? undefined : `${score}`}
      className="tw drawer"
    >
      <div className="tw-body">
        <Segmented
          label="Twin sections"
          value={tab}
          options={TABS}
          format={(t) => TAB_LABEL[t]}
          onChange={(t) => useTwinUi.setState({ tab: t })}
        />
        {note && (
          <p className="tw-note" role="status">
            {note}.{' '}
            <button className="btn" onClick={() => useStore.getState().undo()}>
              Undo
            </button>
          </p>
        )}
        {tab === 'health' ? (
          <TwinHealthTab
            onFix={fix}
            onShow={onShow}
            onOpenMaintenance={onOpenMaintenance}
            onOpenHealth={onOpenHealth}
            onOpenRack={onOpenRack}
          />
        ) : (
          <TwinSyncTab />
        )}
      </div>
    </HudPanel>
  );
}
